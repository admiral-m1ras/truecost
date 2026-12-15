// S1b: does Adaption work from Node, and how? Four calls, one line of results each.
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/probe-adaption.mjs
// Env: ADAPTION_API_KEY (required), ADAPTION_BASE_URL, PROBE_MODELS (default "qwen3.5-397b,gemma-4-31b-it"),
//      PROBE_IMAGE (a JPEG; default fixtures/letters/whitmore.jpg, else .png), PROBE_EFFORT (reasoning_effort, optional).
// Never prints the key. Results go to stdout as a Markdown table for docs/adaption-notes.md.
import { existsSync, readFileSync } from "node:fs";
import { ExtractedOfferJsonSchema, ExtractedOfferSchema } from "../lib/contracts.ts";

const KEY = process.env.ADAPTION_API_KEY;
const BASE = process.env.ADAPTION_BASE_URL ?? "https://api.prod.adaptionlabs.ai";
const MODELS = (process.env.PROBE_MODELS ?? "qwen3.5-397b,gemma-4-31b-it").split(",").map((s) => s.trim());
const EFFORT = process.env.PROBE_EFFORT;
if (!KEY) {
  console.error("ADAPTION_API_KEY is not set: put .env.local next to package.json.");
  process.exit(1);
}

const { $schema: _drop, ...SCHEMA } = ExtractedOfferJsonSchema;
void _drop;
const SYSTEM = "You extract data from a US college financial aid offer letter. Copy what the letter says. Use null for missing values.";
const letter = readFileSync("fixtures/letters/whitmore.txt", "utf8");
const expected = JSON.parse(readFileSync("fixtures/offers/whitmore.json", "utf8"));
const imagePath = process.env.PROBE_IMAGE ?? ["fixtures/letters/whitmore.jpg", "fixtures/letters/whitmore.png"].find(existsSync);
const pdfPath = "fixtures/letters/whitmore.pdf";
const b64 = (p) => readFileSync(p).toString("base64");
const mime = (p) => (p.endsWith(".png") ? "image/png" : p.endsWith(".webp") ? "image/webp" : "image/jpeg");

const rows = [];
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function timed(fn) {
  const t = Date.now();
  try {
    return { ...(await fn()), ms: Date.now() - t };
  } catch (e) {
    return { status: "ERR", note: String(e?.message ?? e).slice(0, 160), ms: Date.now() - t };
  }
}

/** Is `content` JSON that zod accepts, and do the aid amounts match the fixture? */
function judge(content) {
  let data;
  try {
    data = JSON.parse(String(content).replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { schema: "not JSON", match: "-" };
  }
  const r = ExtractedOfferSchema.safeParse(data);
  if (!r.success) return { schema: `zod: ${r.error.issues.slice(0, 2).map((i) => i.path.join(".") + " " + i.message).join("; ")}`, match: "-" };
  const amounts = (o) => o.aidItems.map((i) => i.amount).sort((a, b) => a - b).join(",");
  const ok = amounts(r.data) === amounts(expected) && r.data.stated.netCost === expected.stated.netCost;
  return { schema: "ok", match: ok ? "yes" : `no (${amounts(r.data)}; net ${r.data.stated.netCost})` };
}

async function chat(model, parts, label) {
  const body = {
    model,
    temperature: 0,
    max_tokens: 4000,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: parts },
    ],
    response_format: { type: "json_schema", json_schema: { name: "extracted_offer", strict: true, schema: SCHEMA } },
  };
  if (EFFORT) body.reasoning_effort = EFFORT;
  const r = await timed(async () => {
    const res = await fetch(`${BASE}/api/v1/chat/completions`, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(180_000) });
    const text = await res.text();
    if (!res.ok) return { status: res.status, note: text.slice(0, 200).replace(/\s+/g, " ") };
    const json = JSON.parse(text);
    const msg = json.choices?.[0]?.message ?? {};
    const reasoningTokens = json.usage?.completion_tokens_details?.reasoning_tokens ?? 0;
    const thinking = msg.reasoning_content || msg.reasoning ? `reasoning_content ${String(msg.reasoning_content ?? msg.reasoning).length} ch` : /<think>/.test(msg.content ?? "") ? "<think> in content" : "no";
    return {
      status: res.status,
      ...judge(msg.content ?? ""),
      thinking: `${thinking}; reasoning_tokens ${reasoningTokens}`,
      note: `in ${json.usage?.prompt_tokens ?? "?"} / out ${json.usage?.completion_tokens ?? "?"} tok, finish ${json.choices?.[0]?.finish_reason}, model ${json.model}`,
    };
  });
  rows.push({ call: label, model, ...r });
  return r;
}

async function responses(model, content, label) {
  const r = await timed(async () => {
    const res = await fetch(`${BASE}/api/v1/responses`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, instructions: SYSTEM + " Answer with JSON only.", input: [{ role: "user", content }], max_output_tokens: 4000, temperature: 0 }),
      signal: AbortSignal.timeout(180_000),
    });
    const text = await res.text();
    if (!res.ok) return { status: res.status, note: text.slice(0, 200).replace(/\s+/g, " ") };
    const json = JSON.parse(text);
    const thinking = (json.output ?? []).some((o) => o.type === "reasoning") ? "reasoning item" : "no";
    return { status: res.status, ...judge(json.output_text ?? ""), thinking, note: `status ${json.status}, cost $${json.usage?.cost ?? "?"}` };
  });
  rows.push({ call: label, model, ...r });
  return r;
}

// (1) models
{
  const r = await timed(async () => {
    const res = await fetch(`${BASE}/api/v1/models?type=hosted`, { headers });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, note: (json.data ?? []).map((m) => m.id).join(", ") || JSON.stringify(json).slice(0, 200) };
  });
  rows.push({ call: "1 GET /models?type=hosted", model: "-", ...r });
}

const textParts = [{ type: "text", text: `Letter text:\n\n${letter}` }];
const imageParts = imagePath && [
  { type: "text", text: "Extract the offer from this letter photo." },
  { type: "image_url", image_url: { url: `data:${mime(imagePath)};base64,${b64(imagePath)}`, detail: "high" } },
];
const pdfParts = existsSync(pdfPath) && [
  { type: "text", text: "Extract the offer from this PDF letter." },
  { type: "file", file: { filename: "whitmore.pdf", file_data: `data:application/pdf;base64,${b64(pdfPath)}` } },
];

for (const model of MODELS) {
  const t = await chat(model, textParts, "2 chat: text + json_schema");
  if (t.status === 404 || t.status === 405) {
    await responses(model, [{ type: "input_text", text: `Letter text:\n\n${letter}` }], "2b responses: text");
    if (imageParts) await responses(model, [{ type: "input_text", text: "Extract the offer from this letter photo." }, { type: "input_image", image_url: imageParts[1].image_url.url }], "3b responses: image");
    if (pdfParts) await responses(model, [{ type: "input_text", text: "Extract the offer from this PDF letter." }, { type: "input_file", filename: "whitmore.pdf", file_data: pdfParts[1].file.file_data }], "4b responses: pdf");
    continue;
  }
  if (imageParts) await chat(model, imageParts, `3 chat: ${imagePath.split("/").pop()} image_url`);
  else rows.push({ call: "3 image", model, status: "skip", note: "no image (run S2 first)" });
  if (pdfParts) await chat(model, pdfParts, "4 chat: PDF file part");
  else rows.push({ call: "4 pdf", model, status: "skip", note: "no PDF (run S2 first)" });
}

const cell = (v) => String(v ?? "-").replace(/\|/g, "/");
console.log(`\nbase ${BASE}${EFFORT ? `, reasoning_effort=${EFFORT}` : ""}, ${new Date().toISOString()}\n`);
console.log("| Call | Model | HTTP | ms | Schema (zod) | Amounts = fixture | Thinking | Notes |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${[r.call, r.model, r.status, r.ms, r.schema, r.match, r.thinking, r.note].map(cell).join(" | ")} |`);
