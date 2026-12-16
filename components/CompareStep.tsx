"use client";

import dynamic from "next/dynamic";
import { useState, type CSSProperties, type ReactNode } from "react";
import { DEFAULT_ASSUMPTIONS, type Comparison, type OfferAnalysis } from "@/lib/contracts";
import type { AnalysisBundle } from "@/lib/client/analyze";
import { COA_LABEL } from "@/lib/client/category";
import { plural, usd, usdPerMonth, usdSigned } from "@/lib/client/format";
import type { OfferEntry } from "@/lib/client/types";
import { ArrowLeftIcon, ArrowRightIcon, InfoIcon } from "./icons";
import { NegotiatePanel } from "./NegotiatePanel";
import { ScorecardBlock } from "./ScorecardBlock";
import { WhatIf } from "./WhatIf";
import { Badge, Button, Callout, Card, CountUp, Skeleton, StepHeader, cn } from "./ui";

const CompareChart = dynamic(() => import("./CompareChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full sm:h-80" />,
});

interface Props {
  entries: OfferEntry[];
  bundle: AnalysisBundle;
  onBack: () => void;
  onUpload: () => void;
  onReview: () => void;
  /** Replays the short version of the results. */
  onStory: () => void;
}

interface Row {
  key: string;
  label: string;
  hint?: string;
  hero?: boolean;
  cell: (a: OfferAnalysis, c: Comparison) => ReactNode;
}

const muted = (text: string) => <span className="text-muted">{text}</span>;

function debtCell(debt: number, monthly: number, years: number, none: string): ReactNode {
  if (debt <= 0) return muted(none);
  return (
    <>
      <span className="num block font-semibold">{usd(debt)}</span>
      <span className="num block text-xs text-muted">
        {usdPerMonth(monthly)} for {years} years
      </span>
    </>
  );
}

const ROWS: Row[] = [
  {
    key: "stated",
    label: "The letter says you pay",
    hint: "per year",
    cell: (a) => (a.statedNetCost === null ? muted("Not stated") : <span className="num">{usd(a.statedNetCost)}</span>),
  },
  {
    key: "real",
    label: "What you actually pay",
    hint: "year 1, GAO method",
    cell: (a) => <span className="num font-semibold">{usd(a.netPriceGao)}</span>,
  },
  {
    key: "gap",
    label: "The letter is low by",
    hint: "per year",
    cell: (a) =>
      a.understatement && a.understatement.total >= 1 ? (
        <span className="num font-semibold text-debt">{usdSigned(a.understatement.total)}</span>
      ) : (
        muted("Nothing found")
      ),
  },
  {
    key: "four",
    label: "Four-year net price",
    hint: "costs rise 3% a year",
    hero: true,
    cell: (a) => <CountUp value={Math.round(a.fourYear.totalNetPrice)} format={usd} className="display text-4xl" />,
  },
  {
    key: "delta",
    label: "More than the cheapest",
    cell: (a, c) => {
      const d = c.deltas[a.id] ?? 0;
      return d < 1 ? <Badge tone="gift">Cheapest</Badge> : <span className="num font-semibold text-debt">{usdSigned(d)}</span>;
    },
  },
  {
    key: "student",
    label: "Student debt at graduation",
    hint: "principal borrowed",
    cell: (a) => debtCell(a.fourYear.studentDebt, a.monthly.student, a.monthly.studentYears, "None"),
  },
  {
    key: "parent",
    label: "Parent PLUS debt",
    hint: "your parents' loan",
    cell: (a) => debtCell(a.fourYear.parentDebt, a.monthly.parent, a.monthly.parentYears, "None"),
  },
  {
    key: "flags",
    label: "Flags",
    cell: (a) => {
      const high = a.flags.filter((f) => f.severity === "high").length;
      return a.flags.length === 0 ? (
        muted("None")
      ) : (
        <span className="num">
          {a.flags.length}
          {high > 0 && <span className="text-debt"> · {high} high</span>}
        </span>
      );
    },
  },
];

/** The one-sentence finding: who the letters call cheapest, and who really is. */
function Headline({ analyses, comparison }: { analyses: OfferAnalysis[]; comparison: Comparison }) {
  const cheapest = analyses.find((a) => a.id === comparison.cheapestId) ?? analyses[0];
  const stated = analyses.filter((a) => a.statedNetCost !== null);
  const byLetter = stated.length > 1 ? stated.reduce((m, a) => ((a.statedNetCost ?? 0) < (m.statedNetCost ?? 0) ? a : m)) : null;

  if (analyses.length < 2) {
    return (
      <p className="display text-3xl leading-[1.08] sm:text-4xl">
        With one letter there is nothing to compare yet. Add another to see which college really costs less.
      </p>
    );
  }
  if (byLetter && byLetter.id !== cheapest.id) {
    const extra = comparison.deltas[byLetter.id] ?? 0;
    return (
      <p className="display text-3xl leading-[1.08] sm:text-4xl lg:text-5xl">
        By the letters, {byLetter.school} looks cheapest at <span className="num">{usd(byLetter.statedNetCost ?? 0)}</span> a year. Over four
        years it costs <span className="num text-accent">{usd(byLetter.fourYear.totalNetPrice)}</span>:{" "}
        <span className="num text-accent">{usd(extra)}</span> more than {cheapest.school}
        {byLetter.fourYear.parentDebt > 0 && (
          <>
            , and it leaves <span className="num text-accent">{usd(byLetter.fourYear.parentDebt)}</span> of Parent PLUS debt with your parents
          </>
        )}
        .
      </p>
    );
  }
  const runnerUp = analyses
    .filter((a) => a.id !== cheapest.id)
    .reduce((m, a) => ((comparison.deltas[a.id] ?? 0) < (comparison.deltas[m.id] ?? 0) ? a : m));
  return (
    <p className="display text-3xl leading-[1.08] sm:text-4xl lg:text-5xl">
      {cheapest.school} is the cheapest over four years at <span className="num">{usd(cheapest.fourYear.totalNetPrice)}</span>. The next,{" "}
      {runnerUp.school}, costs <span className="num">{usd(comparison.deltas[runnerUp.id] ?? 0)}</span> more.
    </p>
  );
}

function Assumptions() {
  const a = DEFAULT_ASSUMPTIONS;
  const i = a.imputedIndirect;
  const tiers = a.repaymentTiers.map((t) => t.years).join(", ");
  const items: string[] = [
    "Net price is the cost of attendance minus gifts only: grants and scholarships. Loans and work-study are not subtracted. This is the method the GAO calls best practice.",
    `When a letter leaves out a cost, we add a typical amount: ${COA_LABEL.housingFood.toLowerCase()} ${usd(i.housingFood)}, ${COA_LABEL.books.toLowerCase()} ${usd(i.books)}, ${COA_LABEL.transportation.toLowerCase()} ${usd(i.transportation)}, ${COA_LABEL.personal.toLowerCase()} ${usd(i.personal)}.`,
    `The whole cost of attendance rises ${a.tuitionGrowthPct}% a year. Gifts stay flat, and a gift marked first-year only counts in year 1 only.`,
    `Debt is the principal borrowed over ${a.years} years at the year-1 amounts. It leaves out interest that builds while you study, and any rise in federal loan limits.`,
    `Monthly payments assume the Tiered Standard plan: ${tiers} years, depending on the balance. Rates are ${a.studentLoanAprPct}% for student loans and ${a.parentPlusAprPct}% for Parent PLUS.`,
    "Parent PLUS is your parents' debt and needs a credit check. Payments can start right after each payout. We show the payment as if repayment began at graduation.",
  ];
  return (
    <section aria-labelledby="assumptions-title">
      <h2 id="assumptions-title" className="display text-3xl">
        What these numbers assume
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-2">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        TrueCost explains offers. It isn&apos;t financial advice. Confirm final numbers with each college&apos;s financial aid office.
      </p>
    </section>
  );
}

function YearTable({ analyses }: { analyses: OfferAnalysis[] }) {
  const years = Math.max(...analyses.map((a) => a.fourYear.netPriceByYear.length));
  return (
    <details className="group mt-4 rounded-lg border border-line bg-surface">
      <summary className="flex h-11 cursor-pointer items-center px-4 text-sm font-medium select-none">Show the numbers by year</summary>
      <div className="overflow-x-auto border-t border-line px-4 pb-4">
        <table className="mt-3 w-full min-w-[320px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="py-2 pr-4 font-medium">
                Net price
              </th>
              {analyses.map((a) => (
                <th key={a.id} scope="col" className="py-2 pl-4 text-right font-medium">
                  {a.school}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {Array.from({ length: years }, (_, y) => (
              <tr key={y}>
                <th scope="row" className="py-2 pr-4 text-left font-normal text-ink-2">
                  Year {y + 1}
                </th>
                {analyses.map((a) => (
                  <td key={a.id} className="num py-2 pl-4 text-right">
                    {usd(a.fourYear.netPriceByYear[y] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="font-semibold">
              <th scope="row" className="py-2 pr-4 text-left font-semibold">
                Four years
              </th>
              {analyses.map((a) => (
                <td key={a.id} className="num py-2 pl-4 text-right">
                  {usd(a.fourYear.totalNetPrice)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function CompareStep({ entries, bundle, onBack, onUpload, onReview, onStory }: Props) {
  const analyses = bundle.list;
  const comparison = bundle.comparison;
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const skipped = entries.filter((e) => !bundle.byId[e.id]?.analysis);

  // One college is "the one to work on" for What if and the appeal letter. By default, the one that
  // costs the most over four years: it has the most to gain from more aid.
  const priciest =
    comparison && analyses.length > 0
      ? analyses.reduce((m, a) => ((comparison.deltas[a.id] ?? 0) > (comparison.deltas[m.id] ?? 0) ? a : m), analyses[0])
      : null;
  const [picked, setPicked] = useState<string | null>(null);
  const targetId = analyses.some((a) => a.id === picked) ? (picked as string) : (priciest?.id ?? "");

  return (
    <div>
      <StepHeader step={4} label="Compare" title="What each college really costs.">
        {analyses.length > 0 && comparison && (
          <Button variant="secondary" onClick={onStory}>
            Watch the short version <ArrowRightIcon />
          </Button>
        )}
      </StepHeader>

      {skipped.length > 0 && (
        <Callout tone="warn" icon={<InfoIcon className="mt-0.5" />} title="Left out of the comparison" className="mt-6" role="status">
          <ul className="space-y-1">
            {skipped.map((e) => (
              <li key={e.id}>
                {e.school || e.fileName}: {bundle.byId[e.id]?.message ?? "no result."}
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="sm" className="mt-3" onClick={onReview}>
            Check the lines
          </Button>
        </Callout>
      )}

      {analyses.length === 0 || !comparison ? (
        <Card className="mt-8 p-6">
          <p className="text-base font-semibold">Nothing to compare yet</p>
          <p className="mt-1 text-sm text-ink-2">Upload a letter, or try the sample letters.</p>
          <Button className="mt-4" onClick={onUpload}>
            Go to upload
          </Button>
        </Card>
      ) : (
        <>
          <div className="grain enter mt-12 overflow-hidden rounded-[28px] bg-night p-8 text-cream sm:p-12" style={{ "--d": "150ms" } as CSSProperties} aria-live="polite">
            <p className="kicker mb-6 text-cream-2">The finding</p>
            <Headline analyses={analyses} comparison={comparison} />
          </div>

          {/* md and up: one table, a column per college */}
          <Card className="mt-8 hidden overflow-hidden md:block" data-reveal>
            <table className="w-full table-fixed text-sm">
              <caption className="sr-only">Colleges compared side by side</caption>
              <colgroup>
                <col className="w-56" />
                {analyses.map((a) => (
                  <col key={a.id} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-line align-bottom">
                  <td className="px-6 py-6" />
                  {analyses.map((a) => (
                    <th key={a.id} scope="col" className="px-4 py-6 text-left align-bottom">
                      <span className="display block text-3xl break-words">{a.school}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {entryById.get(a.id)?.origin === "sample" && <Badge tone="neutral">Sample</Badge>}
                        {a.id === comparison.cheapestId && analyses.length > 1 && <Badge tone="gift">Cheapest over 4 years</Badge>}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ROWS.map((row) => (
                  <tr key={row.key} className={cn(row.hero && "bg-paper")}>
                    <th scope="row" className="px-6 py-4 text-left align-top font-medium">
                      {row.label}
                      {row.hint && <span className="block text-xs font-normal text-muted">{row.hint}</span>}
                    </th>
                    {analyses.map((a) => (
                      <td key={a.id} className="px-4 py-4 align-top">
                        {row.cell(a, comparison)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* below md: one card per college */}
          <div className="mt-6 space-y-4 md:hidden">
            {analyses.map((a) => (
              <Card key={a.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{a.school}</h2>
                  {entryById.get(a.id)?.origin === "sample" && <Badge tone="neutral">Sample</Badge>}
                  {a.id === comparison.cheapestId && analyses.length > 1 && <Badge tone="gift">Cheapest over 4 years</Badge>}
                </div>
                <dl className="mt-3 divide-y divide-line">
                  {ROWS.map((row) => (
                    <div key={row.key} className={cn("flex items-start justify-between gap-4 py-2", row.hero && "bg-paper -mx-4 px-4")}>
                      <dt className="text-sm text-ink-2">
                        {row.label}
                        {row.hint && <span className="block text-xs text-muted">{row.hint}</span>}
                      </dt>
                      <dd className="text-right text-sm">{row.cell(a, comparison)}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ))}
          </div>

          {analyses.length > 1 && <WhatIf entries={entries} bundle={bundle} targetId={targetId} onTargetChange={setPicked} />}

          <section className="mt-20" aria-labelledby="chart-title" data-reveal>
            <p className="kicker text-muted">Year by year</p>
            <h2 id="chart-title" className="display mt-3 text-4xl sm:text-5xl">
              Net price over {plural(analyses[0].fourYear.netPriceByYear.length, "year")}
            </h2>
            <Card className="mt-8 p-4 sm:p-8">
              <CompareChart analyses={analyses} />
            </Card>
            <YearTable analyses={analyses} />
          </section>

          <ScorecardBlock entries={entries} analyses={analyses} onReview={onReview} />

          {analyses.length > 1 && <NegotiatePanel analyses={analyses} comparison={comparison} targetId={targetId} onTargetChange={setPicked} />}

          <section className="mt-20 border-t border-line pt-10">
            <Assumptions />
          </section>
        </>
      )}

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Back to X-Ray
        </Button>
        <Button variant="ghost" onClick={onUpload}>
          Add or replace letters
        </Button>
      </div>
    </div>
  );
}
