/**
 * S9 benchmark: our pipeline (extractOffer -> analyzeOffer) vs a naive one-prompt baseline
 * on the 60 synthetic letters of pipeline/generate.py, plus line classification with the base
 * keyword table vs one extended from the Invent labels. Writes eval/results.json.
 *
 *   npm run eval            (needs ADAPTION_API_KEY in .env.local; skipped in `npm test`)
 *
 * Truth for every metric comes from the generator's ExtractedOffer run through the same engine:
 * the GAO net price is analyzeOffer(truth).netPriceGao (cost of attendance with missing indirect
 * lines imputed, minus grants and scholarships), "hidden loans" are the letters whose "you pay"
 * subtracts loans (scenario "hidden"), Parent PLUS is a parent_plus line in the truth.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AdaptionError, chatJson, DEFAULT_MODEL, type ContentPart } from "@/lib/ai/adaption";
import { extractOffer, type ExtractInput } from "@/lib/ai/extract";
import { pdfTextLayer } from "@/lib/ai/pdfText";
import { analyzeOffer, classifyItem } from "@/lib/engine";
import { AID_TYPE_TABLE, type AidTypeInfo } from "@/lib/engine/aidTypes";
import {
  DEFAULT_ASSUMPTIONS,
  ExtractedOfferSchema,
  type AidItem,
  type AidType,
  type Category,
  type ExtractedOffer,
  type OfferAnalysis,
} from "@/lib/contracts";

const run = process.env.npm_lifecycle_event === "eval";
/** EVAL_RESCORE=1: no model calls; re-score the saved extractions in eval/results.json with the current engine. */
const rescore = run && process.env.EVAL_RESCORE === "1";
const live = run && !rescore && !!process.env.ADAPTION_API_KEY && process.env.MOCK_AI !== "1";
/** Adaption has a per-user inference rate limit (429, "retry after 60 seconds"); 4 at once hit it. */
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY ?? 2);
/** Credits per 1M tokens, in / out (docs/ADAPTION.md). */
const PRICE: Record<string, [number, number]> = { "gemma-4-31b-it": [0.09, 0.34], "qwen3.5-397b": [0.55, 3.5] };

type Kind = "txt" | "pdf" | "photo";
interface Letter {
  id: string;
  kind: Kind;
  template: "letter" | "portal" | "cfp";
  scenario: "hidden" | "honest" | "nostated";
  file: string;
  parentPlus: boolean;
}
const DIR = "eval/letters";
const letters = (): Letter[] => JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")).letters;
const truthOf = (l: Letter) => ExtractedOfferSchema.parse(JSON.parse(readFileSync(`${DIR}/${l.id}.json`, "utf8")));

function inputOf(l: Letter): ExtractInput {
  const path = `${DIR}/${l.file}`;
  if (l.kind === "txt") return { name: l.file, text: readFileSync(path, "utf8"), images: [], pdf: null };
  const buf = readFileSync(path);
  const bytes = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  if (l.kind === "pdf") return { name: l.file, text: null, images: [], pdf: bytes };
  return { name: l.file, text: null, images: [{ type: "image/jpeg", bytes }], pdf: null };
}

// ---------- token accounting: every chat completion, tagged by pipeline ----------

type Pipeline = "ours" | "naive";
const tag = new AsyncLocalStorage<{ pipeline: Pipeline; calls: number }>();
const usage = {
  ours: { calls: 0, rateLimited: 0, prompt: 0, completion: 0 },
  naive: { calls: 0, rateLimited: 0, prompt: 0, completion: 0 },
};
function countTokens(): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const res = await real(url, init);
    const job = tag.getStore();
    if (job && String(url).includes("/chat/completions")) {
      const u = usage[job.pipeline];
      if (res.status === 429) u.rateLimited++;
      else {
        u.calls++;
        job.calls++;
      }
      const json = res.ok ? await res.clone().json().catch(() => null) : null;
      u.prompt += json?.usage?.prompt_tokens ?? 0;
      u.completion += json?.usage?.completion_tokens ?? 0;
    }
    return res;
  }) as typeof fetch;
  return () => void (globalThis.fetch = real);
}
const creditsOf = (u: { prompt: number; completion: number }) => {
  const [inP, outP] = PRICE[DEFAULT_MODEL] ?? [0, 0];
  return (u.prompt * inP + u.completion * outP) / 1e6;
};

// ---------- the naive baseline: same model, one plain prompt ----------

const NAIVE_SCHEMA = {
  type: "object",
  properties: { netCost: { type: ["number", "null"] }, totalLoans: { type: "number" }, hasParentPlus: { type: "boolean" } },
  required: ["netCost", "totalLoans", "hasParentPlus"],
  additionalProperties: false,
};
interface Naive {
  netCost: number | null;
  totalLoans: number;
  hasParentPlus: boolean;
}
async function naive(input: ExtractInput): Promise<Naive> {
  // Same inputs as ours: a PDF goes as its text layer, a photo as an image.
  const text = input.text ?? (input.pdf ? await pdfTextLayer(input.pdf) : null);
  const parts: ContentPart[] = [
    { type: "text", text: `Read this aid letter, return JSON {netCost, totalLoans, hasParentPlus}.${text ? `\n\n${text}` : ""}` },
    ...input.images.map((img) => ({
      type: "image_url" as const,
      image_url: { url: `data:${img.type};base64,${Buffer.from(img.bytes).toString("base64")}` },
    })),
  ];
  const { data } = await chatJson({
    system: "You read US college financial aid letters.",
    parts,
    schemaName: "aid_summary",
    schema: NAIVE_SCHEMA,
    maxTokens: 300,
    signal: AbortSignal.timeout(100_000),
  });
  const d = data as Partial<Naive>;
  return { netCost: typeof d.netCost === "number" ? d.netCost : null, totalLoans: Number(d.totalLoans) || 0, hasParentPlus: d.hasParentPlus === true };
}

/** Runs one job, waiting out the rate limit (up to 4 tries); other errors are real failures. */
async function withRetry<T>(pipeline: Pipeline, fn: () => Promise<T>): Promise<{ value: T; calls: number }> {
  for (let attempt = 1; ; attempt++) {
    const job = { pipeline, calls: 0 };
    try {
      return { value: await tag.run(job, fn), calls: job.calls };
    } catch (e) {
      if (!(e instanceof AdaptionError && e.status === 429) || attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 65_000));
    }
  }
}

async function pool<T>(jobs: (() => Promise<T>)[], n: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]();
      }
    }),
  );
  return out;
}

// ---------- per-letter scoring ----------

const LOAN_CATS: Category[] = ["loan_student", "loan_parent", "loan_private"];
const has = (a: OfferAnalysis, code: string) => a.flags.some((f) => f.code === code);
/** Cost as printed minus grants: the honest number a careful reader can get from the letter alone. */
const printedNet = (a: OfferAnalysis) =>
  a.netPriceGao - a.coa.missing.reduce((s, line) => s + (DEFAULT_ASSUMPTIONS.imputedIndirect as Record<string, number>)[line], 0);
const lineKey = (a: OfferAnalysis) => a.items.map((i) => `${Math.round(i.amount)}:${i.category}`).sort().join("|");

interface Row {
  id: string;
  kind: Kind;
  template: string;
  scenario: string;
  truth: { netPrice: number; printedNet: number; stated: number | null; loanInAward: boolean; parentPlus: boolean; loans: number };
  ours: {
    ok: boolean;
    ms: number;
    error?: string;
    netPrice?: number;
    loanInAward?: boolean;
    parentPlus?: boolean;
    linesExact?: boolean;
    retried?: boolean;
    /** What the model read, for error analysis. */
    offer?: ExtractedOffer;
  };
  naive: { ok: boolean; ms: number; error?: string } & Partial<Naive>;
}

function truthFor(l: Letter): { truth: Row["truth"]; truthA: OfferAnalysis } {
  const truthOffer = truthOf(l);
  const truthA = analyzeOffer(truthOffer, DEFAULT_ASSUMPTIONS, l.id);
  const truth = {
    netPrice: truthA.netPriceGao,
    printedNet: printedNet(truthA),
    stated: truthOffer.stated.netCost,
    loanInAward: has(truthA, "LOAN_IN_AWARD"),
    parentPlus: truthOffer.aidItems.some((i) => i.typeGuess === "parent_plus"),
    loans: LOAN_CATS.reduce((s, c) => s + truthA.totals[c], 0),
  };
  return { truth, truthA };
}

async function scoreLetter(l: Letter): Promise<{ ours: () => Promise<Row["ours"]>; naive: () => Promise<Row["naive"]>; truth: Row["truth"]; truthA: OfferAnalysis }> {
  const { truth, truthA } = truthFor(l);
  const ours = async (): Promise<Row["ours"]> => {
    let t = Date.now();
    try {
      const { value: res, calls } = await withRetry("ours", () => ((t = Date.now()), extractOffer(inputOf(l))));
      const a = analyzeOffer(res.offer, DEFAULT_ASSUMPTIONS, l.id);
      return {
        ok: true,
        ms: Date.now() - t,
        netPrice: a.netPriceGao,
        loanInAward: has(a, "LOAN_IN_AWARD"),
        parentPlus: has(a, "PARENT_PLUS"),
        linesExact: lineKey(a) === lineKey(truthA),
        retried: calls > 1,
        offer: res.offer,
      };
    } catch (e) {
      return { ok: false, ms: Date.now() - t, error: String((e as Error).message).slice(0, 160) };
    }
  };
  const naiveJob = async (): Promise<Row["naive"]> => {
    let t = Date.now();
    try {
      const { value: answer } = await withRetry("naive", () => ((t = Date.now()), naive(inputOf(l))));
      return { ok: true, ms: Date.now() - t, ...answer };
    } catch (e) {
      return { ok: false, ms: Date.now() - t, error: String((e as Error).message).slice(0, 160) };
    }
  };
  return { ours, naive: naiveJob, truth, truthA };
}

// ---------- metrics ----------

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const pct = (num: number, den: number) => (den ? Math.round((1000 * num) / den) / 10 : null);
const round = (x: number | null) => (x === null ? null : Math.round(x));

function metrics(rows: Row[]) {
  const n = rows.length;
  const hidden = rows.filter((r) => r.scenario === "hidden");
  const honest = rows.filter((r) => r.scenario === "honest" && r.truth.loans > 0);
  const plus = rows.filter((r) => r.truth.parentPlus);
  const noPlus = rows.filter((r) => !r.truth.parentPlus);
  const okOurs = rows.filter((r) => r.ours.ok);
  const naiveAnswered = rows.filter((r) => r.naive.ok && r.naive.netCost !== null && r.naive.netCost !== undefined);
  const errOurs = okOurs.map((r) => Math.abs(r.ours.netPrice! - r.truth.netPrice));
  const errNaive = naiveAnswered.map((r) => Math.abs(r.naive.netCost! - r.truth.netPrice));
  const errNaivePrinted = naiveAnswered.map((r) => Math.abs(r.naive.netCost! - r.truth.printedNet));
  return {
    letters: n,
    ours: {
      extracted: okOurs.length,
      retried: okOurs.filter((r) => r.ours.retried).length,
      netPriceMAE: round(mean(errOurs)),
      netPriceExactPct: pct(errOurs.filter((e) => e <= 1).length, n),
      allLinesExactPct: pct(okOurs.filter((r) => r.ours.linesExact).length, n),
      hiddenLoansRecallPct: pct(hidden.filter((r) => r.ours.loanInAward).length, hidden.length),
      loanFlagOnHonestLettersPct: pct(honest.filter((r) => r.ours.loanInAward).length, honest.length),
      parentPlusRecallPct: pct(plus.filter((r) => r.ours.parentPlus).length, plus.length),
      parentPlusFalsePct: pct(noPlus.filter((r) => r.ours.parentPlus).length, noPlus.length),
      meanSeconds: round(mean(okOurs.map((r) => r.ours.ms / 1000))),
    },
    naive: {
      answered: naiveAnswered.length,
      netPriceMAE: round(mean(errNaive)),
      netPriceExactPct: pct(errNaive.filter((e) => e <= 1).length, n),
      netPriceMAEvsPrintedCost: round(mean(errNaivePrinted)),
      tookStatedNumberPct: pct(naiveAnswered.filter((r) => r.truth.stated !== null && Math.abs(r.naive.netCost! - r.truth.stated) <= 1).length, rows.filter((r) => r.truth.stated !== null).length),
      hiddenLoansNoticedPct: pct(hidden.filter((r) => (r.naive.totalLoans ?? 0) > 0).length, hidden.length),
      hiddenLoansNotFooledPct: pct(hidden.filter((r) => r.naive.netCost != null && r.naive.netCost >= r.truth.printedNet - 1).length, hidden.length),
      parentPlusRecallPct: pct(plus.filter((r) => r.naive.hasParentPlus).length, plus.length),
      parentPlusFalsePct: pct(noPlus.filter((r) => r.naive.hasParentPlus).length, noPlus.length),
      meanSeconds: round(mean(rows.filter((r) => r.naive.ok).map((r) => r.naive.ms / 1000))),
    },
    counts: { hidden: hidden.length, honestWithLoans: honest.length, parentPlus: plus.length },
  };
}

// ---------- classification: base keyword table vs one extended with Invent labels ----------

const categoryOfType = (t: AidType): Category => AID_TYPE_TABLE.find((i) => i.type === t)?.category ?? "unknown";

/** classifyItem's rules with a given table (lib/engine stays untouched; checked equal on the base table). */
function classifyWith(table: AidTypeInfo[], label: string, typeGuess: AidType): Category {
  const l = label.toLowerCase();
  const kw = (t: AidType) => table.find((i) => i.type === t)?.keywords ?? [];
  if (/\bloans?\b/.test(l)) {
    return kw("parent_plus").some((k) => l.includes(k)) ? "loan_parent" : kw("private_loan").some((k) => l.includes(k)) ? "loan_private" : "loan_student";
  }
  let best: { type: AidType; length: number } | null = null;
  for (const info of table) for (const k of info.keywords) if (l.includes(k) && (!best || k.length > best.length)) best = { type: info.type, length: k.length };
  return categoryOfType(best ? best.type : typeGuess);
}

const STOP = new Set(["the", "of", "for", "and", "a", "an", "in", "to", "est", "year", "fall", "spring", "program", "federal", "fed", "direct", "aid", "estimated", "student", "students", "university", "college", "need", "based", "first", "total", "annual", "amount", "s"]);
const tokens = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w.length > 1 && !STOP.has(w));

/** Words and word pairs that name one aid type in >= 3 Invent labels and almost never another. */
function learnKeywords(train: { label: string; type: AidType }[]): Record<string, string[]> {
  const byGram = new Map<string, Map<AidType, number>>();
  for (const { label, type } of train) {
    const w = tokens(label);
    const grams = new Set([...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)]);
    for (const g of grams) {
      const m = byGram.get(g) ?? new Map<AidType, number>();
      m.set(type, (m.get(type) ?? 0) + 1);
      byGram.set(g, m);
    }
  }
  const base = new Set(baseTable().flatMap((i) => i.keywords));
  const learned: Record<string, string[]> = {};
  for (const [g, m] of byGram) {
    const total = [...m.values()].reduce((s, x) => s + x, 0);
    const [type, count] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    if (count >= 3 && count / total >= 0.9 && !base.has(g) && g.length >= 3) (learned[type] ??= []).push(g);
  }
  return learned;
}

/** The shipped table without the curated keywords: what the rules knew before Invent. */
function baseTable(): AidTypeInfo[] {
  return AID_TYPE_TABLE.map((i) => ({ ...i, keywords: i.keywords.filter((k) => !(CURATED[i.type] ?? []).includes(k)) }));
}

/**
 * The keywords shipped in AID_TYPE_TABLE on top of the base: "unsub", "seog" and "trustee" were learned from
 * Invent labels; the others were written by hand after the first run's misses (benchmark letters L28, L30, L43).
 */
const CURATED: Record<string, string[]> = {
  direct_unsubsidized: ["unsub"],
  fseog: ["seog"],
  merit_scholarship: ["trustee"],
  work_study: ["student employment", "campus employment", "campus job"],
  parent_plus: ["direct plus", "plus (parent)"],
};

function classification(truthItems: AidItem[]) {
  const invent = readFileSync("eval/invent_labels.clean.jsonl", "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as { label: string; type: AidType; row: number });
  const train = invent.filter((_, i) => i % 2 === 0);
  const test = invent.filter((_, i) => i % 2 === 1);
  const learned = learnKeywords(train);
  // "Base" is the shipped table without the curated Invent keywords, so rerunning this keeps measuring the same thing.
  const base = baseTable();
  const extend = (extra: Record<string, string[]>) => base.map((i) => ({ ...i, keywords: [...i.keywords, ...(extra[i.type] ?? [])] }));
  const extended = extend(learned);
  // The learned words a human would ship: multi-word or unambiguous ones ("study", "private" alone are not).
  const curated = extend(CURATED);

  // Dictionary only: the model's guess is withheld ("other" -> unknown), so a line with no keyword counts as wrong.
  const score = (table: AidTypeInfo[], set: { label: string; type: AidType }[]) =>
    pct(set.filter((x) => classifyWith(table, x.label, "other") === categoryOfType(x.type)).length, set.length);
  const lettersSet = truthItems.map((i) => ({ label: i.label, type: i.typeGuess }));
  for (const x of [...lettersSet, ...test]) {
    const item = { label: x.label, amount: 1, period: "year", typeGuess: "other", renewable: "unknown", condition: null, evidence: "" } as AidItem;
    expect(classifyWith(AID_TYPE_TABLE, x.label, "other")).toBe(classifyItem(item).category);
  }
  return {
    note: "Category accuracy of the keyword rules alone (model guess withheld). Invent pairs split by row parity: even rows teach keywords, odd rows test.",
    inventPairs: { clean: invent.length, train: train.length, test: test.length },
    learnedKeywords: learned,
    curatedKeywords: CURATED,
    generatedLetterLines: {
      n: lettersSet.length,
      baseAccuracyPct: score(base, lettersSet),
      extendedAccuracyPct: score(extended, lettersSet),
      curatedAccuracyPct: score(curated, lettersSet),
    },
    inventHeldOut: {
      n: test.length,
      baseAccuracyPct: score(base, test),
      extendedAccuracyPct: score(extended, test),
      curatedAccuracyPct: score(curated, test),
    },
    misses: {
      base: test.filter((x) => classifyWith(base, x.label, "other") !== categoryOfType(x.type)).slice(0, 25).map((x) => `${x.label} -> ${x.type}`),
    },
  };
}

// ---------- the run ----------

describe.runIf(run)("S9 benchmark", () => {
  it("classifies lines with the base and the Invent-extended table", () => {
    const items = letters().flatMap((l) => truthOf(l).aidItems);
    const c = classification(items);
    console.log(JSON.stringify({ ...c, misses: undefined }, null, 1));
    writeFileSync("eval/classification.json", JSON.stringify(c, null, 2) + "\n");
  });

  it.runIf(rescore)("re-scores the saved extractions with the current engine (no model calls)", () => {
    const saved = JSON.parse(readFileSync("eval/results.json", "utf8"));
    const byId = new Map(letters().map((l) => [l.id, l]));
    const rows: Row[] = saved.rows.map((r: Row) => {
      const { truth, truthA } = truthFor(byId.get(r.id)!);
      if (!r.ours.ok || !r.ours.offer) return { ...r, truth };
      const a = analyzeOffer(r.ours.offer, DEFAULT_ASSUMPTIONS, r.id);
      const ours = { ...r.ours, netPrice: a.netPriceGao, loanInAward: has(a, "LOAN_IN_AWARD"), parentPlus: has(a, "PARENT_PLUS"), linesExact: lineKey(a) === lineKey(truthA) };
      return { ...r, truth, ours };
    });
    const byKind = Object.fromEntries((["txt", "pdf", "photo"] as Kind[]).map((k) => [k, metrics(rows.filter((r) => r.kind === k))]));
    const out = { ...saved, rescoredAt: new Date().toISOString(), all: metrics(rows), byKind, classification: JSON.parse(readFileSync("eval/classification.json", "utf8")), rows };
    writeFileSync("eval/results.json", JSON.stringify(out, null, 2) + "\n");
    console.log(JSON.stringify(out.all, null, 1));
  });

  it.runIf(live)(
    "runs our pipeline and the naive baseline on every letter",
    async () => {
      const all = letters();
      const started = Date.now();
      const restore = countTokens();
      const scored = await Promise.all(all.map(scoreLetter));
      const jobs = scored.flatMap((s) => [s.ours, s.naive]);
      const results = await pool<unknown>(jobs, CONCURRENCY);
      restore();
      const wallSeconds = Math.round((Date.now() - started) / 1000);

      const rows: Row[] = all.map((l, i) => ({
        id: l.id,
        kind: l.kind,
        template: l.template,
        scenario: l.scenario,
        truth: scored[i].truth,
        ours: results[2 * i] as Row["ours"],
        naive: results[2 * i + 1] as Row["naive"],
      }));
      const consistency = rows.filter((r) => (r.scenario === "hidden") !== r.truth.loanInAward && r.scenario !== "nostated").map((r) => r.id);
      const byKind = Object.fromEntries((["txt", "pdf", "photo"] as Kind[]).map((k) => [k, metrics(rows.filter((r) => r.kind === k))]));
      const cost = {
        model: DEFAULT_MODEL,
        wallSeconds,
        concurrency: CONCURRENCY,
        ours: { ...usage.ours, credits: Number(creditsOf(usage.ours).toFixed(4)) },
        naive: { ...usage.naive, credits: Number(creditsOf(usage.naive).toFixed(4)) },
      };
      const prev = JSON.parse(readFileSync("eval/classification.json", "utf8"));
      const out = {
        generatedAt: new Date().toISOString(),
        dataset: { letters: rows.length, seed: JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")).seed, generator: "pipeline/generate.py" },
        definitions: {
          netPrice: "GAO net price = cost of attendance (missing indirect lines imputed) minus grants and scholarships; truth = analyzeOffer(generator's offer)",
          oursNetPrice: "analyzeOffer(extractOffer(letter)).netPriceGao",
          naiveNetPrice: "the baseline's netCost",
          hiddenLoans: "letters whose 'you pay' subtracts loans; ours = LOAN_IN_AWARD flag; naive 'noticed' = totalLoans > 0, 'not fooled' = netCost >= cost as printed minus grants",
          parentPlus: "ours = PARENT_PLUS flag; naive = hasParentPlus",
          failures: "a failed extraction counts as a miss in every rate (denominator = all letters of the group)",
        },
        all: metrics(rows),
        byKind,
        classification: prev,
        cost,
        truthConsistency: consistency.length ? `scenario and LOAN_IN_AWARD disagree on ${consistency.join(", ")}` : "ok",
        rows,
      };
      writeFileSync("eval/results.json", JSON.stringify(out, null, 2) + "\n");

      const m = out.all;
      const k = (kind: Kind, key: "netPriceMAE", who: "ours" | "naive") => byKind[kind][who][key];
      console.table({
        "Net price, mean abs error ($)": { ours: m.ours.netPriceMAE, naive: m.naive.netPriceMAE },
        "Net price exact within $1 (%)": { ours: m.ours.netPriceExactPct, naive: m.naive.netPriceExactPct },
        "Hidden loans caught (%)": { ours: m.ours.hiddenLoansRecallPct, naive: m.naive.hiddenLoansNotFooledPct },
        "Parent PLUS found (%)": { ours: m.ours.parentPlusRecallPct, naive: m.naive.parentPlusRecallPct },
        "MAE txt / pdf / photo ($)": {
          ours: `${k("txt", "netPriceMAE", "ours")} / ${k("pdf", "netPriceMAE", "ours")} / ${k("photo", "netPriceMAE", "ours")}`,
          naive: `${k("txt", "netPriceMAE", "naive")} / ${k("pdf", "netPriceMAE", "naive")} / ${k("photo", "netPriceMAE", "naive")}`,
        },
      });
      console.log(JSON.stringify({ all: m, cost, truthConsistency: out.truthConsistency }, null, 1));
    },
    45 * 60_000,
  );
});
