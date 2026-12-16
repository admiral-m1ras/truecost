"use client";

import { Fragment, type ReactNode } from "react";
import type { OfferAnalysis, ScorecardResult } from "@/lib/contracts";
import { usd } from "@/lib/client/format";
import {
  PROGRAM_LABEL,
  RULE_SOURCE,
  SCORECARD_URL,
  debtToSalary,
  ratioLabel,
  scorecardTarget,
  type ScorecardOutcome,
  type ScorecardTarget,
} from "@/lib/client/scorecard";
import type { OfferEntry } from "@/lib/client/types";
import { useScorecard } from "@/lib/client/useScorecard";
import { ExternalIcon } from "./icons";
import { Badge, Button, Card, Skeleton, cn } from "./ui";

interface Props {
  entries: OfferEntry[];
  analyses: OfferAnalysis[];
  onReview: () => void;
}

/** A card takes 6 rows of the grid. Its own gap equals the grid's, so the rows line up across cards. */
const CARD_ROWS = "row-span-6 grid grid-rows-subgrid gap-y-4 p-4";

const notReported = <span className="text-base font-normal text-muted">Not reported</span>;

function Stat({ label, note, className, children }: { label: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <dl className={className}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-0.5">
        <div className="num text-lg font-semibold">{children}</div>
        {note && <span className="block text-xs text-muted">{note}</span>}
      </dd>
    </dl>
  );
}

/** A bar that is one first-year salary long. The fill is the debt; past 1.00x it is full. */
function RatioBar({ ratio, fill, label }: { ratio: number; fill: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="mt-2 h-2 overflow-hidden rounded-lg bg-neutral-bg">
      <div className={cn("h-full", fill)} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
    </div>
  );
}

function Ratio({ ratio, fill, what }: { ratio: number | null; fill: string; what: string }) {
  if (ratio === null) return notReported;
  return (
    <>
      {ratioLabel(ratio)}
      <RatioBar ratio={ratio} fill={fill} label={`${what}: ${Math.round(ratio * 100)}% of a first-year salary`} />
    </>
  );
}

function CollegeCard({ analysis, result, standIn }: { analysis: OfferAnalysis; result: ScorecardResult; standIn: ScorecardTarget["standIn"] }) {
  const where = [result.city, result.state].filter(Boolean).join(", ");
  // Program figure first; the college-wide median only when the program has none, and it says so.
  const programDebt = result.programDebt;
  const debt = programDebt ?? result.medianDebt;
  const debtNote = programDebt !== null ? "median, graduates of this program" : result.medianDebt !== null ? "median for the whole college, no program figure" : undefined;
  const salary = result.programEarnings;
  const typical = debtToSalary(debt, salary);

  const own = analysis.fourYear.studentDebt;
  const ownRatio = own > 0 ? debtToSalary(own, salary) : null;

  // Six rows, shared with the neighbouring cards (subgrid), so the same figure sits on the same line in every card.
  return (
    <Card className={CARD_ROWS}>
      <div>
        <h3 className="display text-2xl break-words">{analysis.school}</h3>
        <p className="mt-1 text-xs text-muted">
          {standIn
            ? `Scorecard data for ${result.name}, a stand-in for the fictional ${standIn.fictional}`
            : `Scorecard data for ${result.name}${where ? ` (${where})` : ""}`}
        </p>
      </div>

      <Stat label="Debt of graduates" note={debtNote}>
        {debt === null ? notReported : usd(debt)}
      </Stat>
      <Stat label="First-year earnings" note={salary === null ? undefined : "median, 1 year after graduating"}>
        {salary === null ? notReported : usd(salary)}
      </Stat>
      <Stat label="Debt ÷ first-year earnings">
        <Ratio ratio={typical} fill="bg-muted" what="Typical graduate" />
      </Stat>

      <Stat label="Your projected student debt" note="from this letter, over four years" className="border-t border-line pt-4">
        {own > 0 ? usd(own) : <span className="text-base font-normal text-muted">None</span>}
      </Stat>
      <div>
        {own > 0 && (
          <Stat label="Against the same salary">
            <Ratio ratio={ownRatio} fill="bg-ink" what="Your projected debt" />
          </Stat>
        )}
        {ownRatio !== null && (
          <p className="mt-3">
            <Badge tone={ownRatio <= 1 ? "gift" : "debt"}>{ownRatio <= 1 ? "Within the rule of thumb" : "Above the rule of thumb"}</Badge>
          </p>
        )}
        {analysis.fourYear.parentDebt > 0 && (
          <p className="mt-3 text-xs text-muted">
            Parent PLUS ({usd(analysis.fourYear.parentDebt)}) is not counted here. It is your parents&apos; debt.
          </p>
        )}
      </div>
    </Card>
  );
}

function PlainCard({ school, children }: { school: string; children: ReactNode }) {
  return (
    <Card className="row-span-6 p-4">
      <h3 className="display text-2xl break-words">{school}</h3>
      <div className="mt-2 text-sm text-ink-2">{children}</div>
    </Card>
  );
}

function body(
  analysis: OfferAnalysis,
  target: ScorecardTarget | null,
  outcome: ScorecardOutcome | undefined,
  onReview: () => void,
): ReactNode {
  if (!target) {
    return (
      <PlainCard school={analysis.school}>
        <p>Pick the college from the suggestions on the Review step to see College Scorecard data.</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={onReview}>
          Open Review
        </Button>
      </PlainCard>
    );
  }
  if (!outcome) {
    return (
      <PlainCard school={analysis.school}>
        <div aria-busy="true" aria-label="Loading College Scorecard data" className="space-y-3">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-6 w-1/3" />
        </div>
      </PlainCard>
    );
  }
  if (outcome.kind === "none") {
    return (
      <PlainCard school={analysis.school}>
        <p>College Scorecard has no data for this college.</p>
      </PlainCard>
    );
  }
  return <CollegeCard analysis={analysis} result={outcome.result} standIn={target.standIn} />;
}

/** Student debt against a first salary, from College Scorecard. Requests start when Compare opens. */
export function ScorecardBlock({ entries, analyses, onReview }: Props) {
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const rows = analyses.map((analysis) => {
    const entry = entryById.get(analysis.id);
    return { analysis, target: entry ? scorecardTarget(entry) : null };
  });
  const { byId, failed } = useScorecard(rows.flatMap((r) => (r.target ? [r.target.unitid] : [])));

  // A failed request hides the block. Nothing is logged.
  if (failed) return null;

  return (
    <section aria-labelledby="scorecard-title" className="mt-20" data-reveal>
      <p className="kicker text-muted">Outcomes</p>
      <h2 id="scorecard-title" className="display mt-3 text-4xl sm:text-5xl">
        Debt against a first salary
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        What graduates of each college&apos;s nursing program borrow and earn, next to the student debt in your letters. A common rule of
        thumb says total student debt should stay below a first-year salary (
        <a href={RULE_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
          {RULE_SOURCE.name}
        </a>
        ). It is a guideline, not a limit. Each bar is one first-year salary long.
      </p>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        These are figures for {PROGRAM_LABEL}. They are not figures for any other major, including one you enter in the appeal letter below.
      </p>

      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(13.5rem,1fr))] gap-4">
        {rows.map(({ analysis, target }) => (
          <Fragment key={analysis.id}>{body(analysis, target, target ? byId[target.unitid] : undefined, onReview)}</Fragment>
        ))}
      </div>

      <p className="mt-4 max-w-2xl text-xs text-muted">
        Source:{" "}
        <a href={SCORECARD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-ink">
          College Scorecard, U.S. Department of Education <ExternalIcon className="size-3" />
        </a>
        . Debt of graduates is the median federal student loan debt (Stafford and Grad PLUS) of the program&apos;s graduates; it leaves out Parent PLUS
        and private loans. Earnings are the median one year after completing the program. Not reported means Scorecard hides the figure or has none.
      </p>
    </section>
  );
}
