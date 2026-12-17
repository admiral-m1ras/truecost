"use client";

import { DEFAULT_ASSUMPTIONS, type ClassifiedItem, type Flag, type OfferAnalysis } from "@/lib/contracts";
import { CATEGORY_META, COA_LABEL, SEVERITY_META, type CoaKey, type Tone } from "@/lib/client/category";
import { usd, usdSigned } from "@/lib/client/format";
import type { OfferEntry } from "@/lib/client/types";
import { AlertIcon, ExternalIcon } from "./icons";
import type { ReactNode } from "react";
import { Badge, Callout, Card, CountUp, cn } from "./ui";

const TONE_BAR: Record<Tone, string> = {
  gift: "bg-gift",
  earned: "bg-earned",
  debt: "bg-debt",
  unknown: "bg-line-strong",
  neutral: "bg-line-strong",
  info: "bg-info",
};

function Stat({ label, value, note, strong }: { label: string; value: ReactNode; note?: string; strong?: boolean }) {
  return (
    <div className={cn("rounded-lg border p-6 sm:p-8", strong ? "grain border-night bg-night text-cream" : "border-line bg-surface")}>
      <p className={cn("text-sm", strong ? "text-cream-2" : "text-ink-2")}>{label}</p>
      <p className={cn("display mt-4 text-6xl sm:text-7xl", strong && "text-accent")}>{value}</p>
      {note && <p className={cn("mt-4 text-sm", strong ? "text-cream-2" : "text-muted")}>{note}</p>}
    </div>
  );
}

function Composition({ analysis, statedTotalAid }: { analysis: OfferAnalysis; statedTotalAid: number | null }) {
  const t = analysis.totals;
  const loans = t.loan_student + t.loan_parent + t.loan_private;
  const parts = [
    { key: "gift", label: "Gifts", value: t.gift, bar: "bg-gift", note: "you keep it" },
    { key: "earned", label: "Work-study", value: t.earned, bar: "bg-earned", note: "paid for your work" },
    { key: "loans", label: "Loans", value: loans, bar: "bg-debt", note: "you pay it back" },
    { key: "unknown", label: "Not counted", value: t.unknown, bar: "bg-line-strong", note: "check these lines" },
  ].filter((p) => p.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total === 0) return null;
  return (
    <section aria-labelledby={`${analysis.id}-mix`}>
      <h3 id={`${analysis.id}-mix`} className="display text-3xl">
        What the &ldquo;aid&rdquo; is made of
      </h3>
      <p className="mt-1 text-sm text-muted">
        Per year, from every line in the letter
        {statedTotalAid !== null && <> (the letter itself totals it at {usd(statedTotalAid)})</>}.
      </p>
      <div className="mt-6 flex h-10 gap-1 overflow-hidden rounded-lg" role="img" aria-label={parts.map((p) => `${p.label} ${usd(p.value)}`).join(", ")}>
        {parts.map((p) => (
          <div key={p.key} className={p.bar} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <dl className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {parts.map((p) => (
          <div key={p.key} className="flex gap-2">
            <span className={cn("mt-1.5 size-3 shrink-0 rounded-sm", p.bar)} aria-hidden="true" />
            <div>
              <dt className="text-sm text-ink-2">{p.label}</dt>
              <dd className="display num mt-1 text-4xl">{usd(p.value)}</dd>
              <dd className="text-xs text-muted">
                {p.key === "loans" && (t.loan_parent > 0 || t.loan_student > 0)
                  ? [t.loan_student > 0 && `${usd(t.loan_student)} student`, t.loan_parent > 0 && `${usd(t.loan_parent)} parent`, t.loan_private > 0 && `${usd(t.loan_private)} private`]
                      .filter(Boolean)
                      .join(" · ")
                  : p.note}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

function LineList({ items, termsPerYear }: { items: ClassifiedItem[]; termsPerYear: number }) {
  return (
    <ul className="mt-4 space-y-2">
      {items.map((item, i) => {
        const meta = CATEGORY_META[item.category];
        const notes = [
          item.renewable === "no" && "First year only",
          item.renewable === "yes" && "Renews each year",
          item.condition && `Condition: ${item.condition}`,
          item.period === "term" && `${usd(item.amount)} × ${termsPerYear} terms`,
        ].filter(Boolean);
        return (
          <li key={`${item.label}-${i}`} className="flex items-stretch gap-4 rounded-lg border border-line bg-surface p-4">
            <span className={cn("w-1 shrink-0 rounded-full", TONE_BAR[meta.tone])} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{item.label}</p>
                <Badge tone={meta.tone} title={meta.explain}>
                  {meta.label}
                </Badge>
                {item.needsReview && (
                  <Badge tone="earned" title="Our rules weren't sure about this line. Check the type in Review.">
                    <AlertIcon className="size-3.5" /> Check type
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-muted">{meta.explain}</p>
              {notes.length > 0 && <p className="mt-1 text-xs text-ink-2">{notes.join(" · ")}</p>}
            </div>
            <p className="num shrink-0 font-mono text-base font-medium">{usd(item.annualAmount)}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Understatement({ analysis }: { analysis: OfferAnalysis }) {
  const u = analysis.understatement;
  const stated = analysis.statedNetCost;
  const missing = analysis.coa.missing.map((k) => COA_LABEL[k as CoaKey]?.toLowerCase() ?? k);
  if (!u || stated === null) {
    return (
      <Callout tone="info" title="The letter doesn't say what you pay" className="mt-4">
        There is no &ldquo;you pay&rdquo; figure to check. The real net price is {usd(analysis.netPriceGao)} a year.
      </Callout>
    );
  }
  if (Math.abs(u.total) < 1) {
    return (
      <Callout tone="success" title="This letter's number holds up" className="mt-4">
        It says you pay {usd(stated)}, which matches the real net price of {usd(analysis.netPriceGao)} a year.
      </Callout>
    );
  }
  if (u.total < 0) {
    return (
      <Callout tone="info" title="This letter's number is on the safe side" className="mt-4">
        It says you pay {usd(stated)}, more than the real net price of {usd(analysis.netPriceGao)} a year. It may count
        costs we don&apos;t, such as fees or a meal plan upgrade.
      </Callout>
    );
  }
  const rows = [
    {
      key: "indirect",
      label: "Costs the letter left out",
      note: missing.length > 0 ? `We added typical amounts for ${missing.join(", ")}.` : "Costs the letter doesn't count.",
      value: u.indirectOmitted,
    },
    { key: "loans", label: "Loans taken off the bill", note: "The letter subtracted money you must repay.", value: u.loansSubtracted },
    { key: "ws", label: "Work-study taken off the bill", note: "The letter subtracted pay you earn by working.", value: u.workStudySubtracted },
    { key: "other", label: "Not explained by the letter", note: "A gap we couldn't trace to a line.", value: u.unexplained },
  ].filter((r) => r.value > 0);
  return (
    <div className="mt-4">
      <p className="text-base">
        The letter says you pay <strong className="num">{usd(stated)}</strong> a year. The real figure is{" "}
        <strong className="num text-debt">{usd(analysis.netPriceGao)}</strong>, which is{" "}
        <strong className="num text-debt">{usd(u.total)}</strong> more.
      </p>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-sm font-medium">{r.label}</p>
              <p className="num text-sm font-semibold">{usd(r.value)}</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-lg bg-line">
              <div className="h-full rounded-lg bg-debt" style={{ width: `${Math.min(100, (r.value / u.total) * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">{r.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FlagItem({ flag, items }: { flag: Flag; items: ClassifiedItem[] }) {
  const sev = SEVERITY_META[flag.severity];
  const line = flag.itemIndex !== null ? items[flag.itemIndex]?.label : null;
  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <Badge tone={sev.tone} className="mt-0.5">
          {sev.label}
        </Badge>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{flag.title}</p>
          <p className="mt-1 text-sm text-ink-2">{flag.detail}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {line && <span>Line: {line}</span>}
            <a
              href={flag.source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-medium text-info underline underline-offset-2"
            >
              Source: {flag.source.label} <ExternalIcon className="size-3.5" />
            </a>
          </p>
        </div>
        {flag.amount !== null && flag.amount > 0 && <p className="display num shrink-0 text-3xl">{usd(flag.amount)}</p>}
      </div>
    </li>
  );
}

export function XRayCard({ entry, analysis }: { entry: OfferEntry; analysis: OfferAnalysis }) {
  const loans = analysis.totals.loan_student + analysis.totals.loan_parent + analysis.totals.loan_private;
  const parent = analysis.totals.loan_parent;
  const loanInAward = analysis.flags.some((f) => f.code === "LOAN_IN_AWARD");
  const gap = analysis.statedNetCost === null ? null : analysis.netPriceGao - analysis.statedNetCost;
  const unknownCount = analysis.items.filter((i) => i.category === "unknown").length;

  return (
    <Card className="p-5 sm:p-10">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="display text-4xl sm:text-5xl">{analysis.school}</h2>
        {entry.origin === "sample" && <Badge tone="neutral">Sample letter</Badge>}
        {entry.academicYear && <span className="text-sm text-muted">{entry.academicYear}</span>}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Stat
          label="The letter says you pay"
          value={
            analysis.statedNetCost === null ? (
              "Not stated"
            ) : (
              <span className={cn(gap !== null && gap >= 100 && "strike text-muted")}>{usd(analysis.statedNetCost)}</span>
            )
          }
          note={entry.stated.netCostLabel ? `Its label: “${entry.stated.netCostLabel}”` : "per year"}
        />
        <Stat
          label="What you actually pay (GAO method)"
          value={<CountUp value={analysis.netPriceGao} format={usd} delay={200} />}
          note={gap !== null && gap >= 1 ? `${usdSigned(gap)} a year more than the letter says` : "per year: cost of attendance minus gifts only"}
          strong={gap !== null && gap >= 100}
        />
      </div>

      {loanInAward && loans > 0 && (
        <Callout tone="error" icon={<AlertIcon className="mt-0.5 text-debt" />} title={`${usd(loans)} of this “aid” is loans.`} className="mt-4" role="status">
          {parent > 0 ? `${usd(parent)} of it is Parent PLUS: your parents repay it. ` : ""}
          Loans aren&apos;t a discount. You pay them back with interest.
        </Callout>
      )}

      <div className="mt-12">
        <Composition analysis={analysis} statedTotalAid={entry.stated.totalAid} />
      </div>

      <section className="mt-12 border-t border-line pt-10" aria-labelledby={`${analysis.id}-lines`}>
        <h3 id={`${analysis.id}-lines`} className="display text-3xl">
          Line by line
        </h3>
        <p className="mt-1 text-sm text-muted">Amounts are per academic year. Colour shows what each line really is.</p>
        {unknownCount > 0 && (
          <Callout tone="warn" icon={<AlertIcon className="mt-0.5" />} className="mt-4" role="status">
            {unknownCount === 1 ? "One line isn't" : `${unknownCount} lines aren't`} counted because we couldn&apos;t tell what it is. Fix its
            type in Review.
          </Callout>
        )}
        <LineList items={analysis.items} termsPerYear={entry.termsPerYear} />
      </section>

      <section className="mt-12 border-t border-line pt-10" aria-labelledby={`${analysis.id}-gap`}>
        <h3 id={`${analysis.id}-gap`} className="display text-3xl">
          Why the letter&apos;s number is low
        </h3>
        <Understatement analysis={analysis} />
        <p className="mt-4 text-sm text-muted">
          Cost of attendance used: <span className="num font-medium text-ink-2">{usd(analysis.coa.total)}</span>
          {analysis.coa.imputed &&
            ` (includes typical amounts we added: ${analysis.coa.missing
              .map((k) => `${COA_LABEL[k as CoaKey]?.toLowerCase() ?? k} ${usd(DEFAULT_ASSUMPTIONS.imputedIndirect[k as keyof typeof DEFAULT_ASSUMPTIONS.imputedIndirect] ?? 0)}`)
              .join(", ")})`}
          .
        </p>
      </section>

      <section className="mt-12 border-t border-line pt-10" aria-labelledby={`${analysis.id}-flags`}>
        <h3 id={`${analysis.id}-flags`} className="display text-3xl">
          Flags <span className="font-normal text-muted">· {analysis.flags.length}</span>
        </h3>
        {analysis.flags.length === 0 ? (
          <p className="mt-2 text-sm text-ink-2">Nothing to flag. The letter lists its costs and keeps loans separate from gifts.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {analysis.flags.map((flag, i) => (
              <FlagItem key={`${flag.code}-${i}`} flag={flag} items={analysis.items} />
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}
