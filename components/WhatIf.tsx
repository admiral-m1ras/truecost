"use client";

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { whatIf, type AnalysisBundle } from "@/lib/client/analyze";
import { usd } from "@/lib/client/format";
import type { OfferEntry } from "@/lib/client/types";
import { matchAsk } from "@/lib/engine";
import { Button, Segmented, cn } from "./ui";

interface Props {
  entries: OfferEntry[];
  bundle: AnalysisBundle;
  targetId: string;
  onTargetChange: (id: string) => void;
}

/** Slider position of `value` on a range input whose thumb is `thumb` px wide. */
const along = (value: number, max: number, thumb = 26) => `calc(${thumb / 2}px + (100% - ${thumb}px) * ${max > 0 ? value / max : 0})`;

/**
 * "What if they add $X a year in grants?" One college, one slider, and the same engine recomputes the
 * four-year prices. The match point is where that college stops costing more than the cheapest.
 */
export function WhatIf({ entries, bundle, targetId, onTargetChange }: Props) {
  const analyses = bundle.list;
  const comparison = bundle.comparison;
  const target = analyses.find((a) => a.id === targetId) ?? analyses[0];

  // The slider value belongs to one college; picking another starts it at 0.
  const [state, setState] = useState({ id: target.id, extra: 0 });
  const extra = state.id === target.id ? state.extra : 0;

  const ask = comparison ? matchAsk(target, comparison) : 0;
  const biggestAsk = comparison ? Math.max(...analyses.map((a) => matchAsk(a, comparison))) : 0;
  const max = Math.max(10000, Math.ceil((biggestAsk * 1.2) / 1000) * 1000);

  const result = useMemo(() => whatIf(entries, bundle, target.id, extra), [entries, bundle, target.id, extra]);
  if (!comparison || !result || analyses.length < 2) return null;

  const set = (value: number) => setState({ id: target.id, extra: Math.max(0, Math.min(max, value)) });
  // Dragging moves in $100 steps and snaps to the match point when it is close.
  const drag = (raw: number) => set(ask > 0 && Math.abs(raw - ask) <= max * 0.012 ? ask : Math.round(raw / 100) * 100);
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = { ArrowRight: 500, ArrowUp: 500, ArrowLeft: -500, ArrowDown: -500, PageUp: 5000, PageDown: -5000 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    set(Math.round((extra + step) / 100) * 100);
  };

  const before = target.fourYear.totalNetPrice;
  const after = result.list.find((a) => a.id === target.id)?.fourYear.totalNetPrice ?? before;
  const cheapestBefore = analyses.find((a) => a.id === comparison.cheapestId) ?? analyses[0];
  const others = result.list.filter((a) => a.id !== target.id);
  const rival = others.reduce((m, a) => (a.fourYear.totalNetPrice < m.fourYear.totalNetPrice ? a : m), others[0]);
  const lead = rival.fourYear.totalNetPrice - after;
  const scale = Math.max(...analyses.map((a) => a.fourYear.totalNetPrice), 1);
  const wasCheapest = comparison.cheapestId === target.id;

  // The ask is rounded up to the dollar, so at the match point the lead is a few dollars: call that level.
  const level = Math.abs(lead) < 5;
  let verdict: string;
  if (level) verdict = `Level with ${rival.school}.`;
  else if (lead > 0) verdict = `${wasCheapest ? "Already" : "Now"} the cheapest: ${usd(lead)} less than ${rival.school}.`;
  else verdict = `Still ${usd(-lead)} more than ${rival.school}.`;

  return (
    <section aria-labelledby="whatif-title" className="mt-20" data-reveal>
      <p className="kicker text-muted">What if</p>
      <h2 id="whatif-title" className="display mt-3 text-4xl sm:text-5xl">
        What would change the answer?
      </h2>
      <p className="mt-3 max-w-2xl text-base text-ink-2">
        Pick a college and drag. Every price below comes from the same engine, with one more grant on that letter.
      </p>

      <Segmented
        className="mt-6"
        label="College to change"
        value={target.id}
        onChange={onTargetChange}
        options={analyses.map((a) => ({ value: a.id, label: a.school }))}
      />

      <div className="grain mt-6 overflow-hidden rounded-[28px] bg-night p-6 text-cream sm:p-10">
        {/* The slider sits above the sentence: the sentence reflows as numbers change, and that must not move the thumb. */}
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="whatif-range" className="kicker text-cream-2">
              Extra grant aid per year
            </label>
            <span className="num hidden text-sm text-cream-2 sm:inline">up to {usd(max)}</span>
          </div>
          <div className="relative mt-3">
            {ask > 0 && ask <= max && (
              <span aria-hidden className="pointer-events-none absolute top-1 bottom-1 w-px bg-cream/40" style={{ left: along(ask, max) }}>
                <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 font-mono text-[0.6875rem] tracking-[0.1em] text-cream-2 uppercase">
                  match
                </span>
              </span>
            )}
            <input
              id="whatif-range"
              type="range"
              min={0}
              max={max}
              step={1}
              value={extra}
              onChange={(e) => drag(Number(e.target.value))}
              onKeyDown={keys}
              aria-valuetext={`${usd(extra)} more a year`}
              className="range relative"
              style={{ "--p": along(extra, max) } as CSSProperties}
            />
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            {ask > 0 && (
              <Button variant="accent" size="sm" onClick={() => set(ask)}>
                Match {cheapestBefore.school}
              </Button>
            )}
            <Button variant="outline-light" size="sm" onClick={() => set(0)} disabled={extra === 0}>
              Reset
            </Button>
          </div>
        </div>

        <p className="display mt-10 text-3xl leading-[1.1] sm:text-4xl lg:text-5xl" aria-live="polite">
          With <span className="num text-accent">{usd(extra)}</span> more a year in grants, {target.school} costs{" "}
          <span className="num">{usd(after)}</span> over four years. <span className="text-cream-2">{verdict}</span>
        </p>

        <ul className="mt-10 space-y-4" aria-label="Four-year net price with this change">
          {result.list.map((a) => {
            const isTarget = a.id === target.id;
            const isCheapest = a.id === result.comparison.cheapestId;
            return (
              <li key={a.id}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className={cn("truncate", isTarget ? "text-cream" : "text-cream-2")}>{a.school}</span>
                    {isCheapest && <span className="shrink-0 rounded-full bg-gift-bg px-2 py-0.5 text-xs font-medium text-gift">Cheapest</span>}
                  </span>
                  <span className={cn("num shrink-0", isTarget ? "text-cream" : "text-cream-2")}>{usd(a.fourYear.totalNetPrice)}</span>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-night-2">
                  {isTarget && <div className="absolute inset-y-0 left-0 rounded-full border border-cream/25" style={{ width: `${(before / scale) * 100}%` }} />}
                  <div
                    className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out", isTarget ? "bg-accent" : "bg-cream-2/70")}
                    style={{ width: `${Math.max(0, a.fourYear.totalNetPrice / scale) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {ask > 0 && (
        <div className="mt-6 grid gap-2 rounded-[20px] border border-line bg-surface p-6 sm:grid-cols-[auto_1fr] sm:items-baseline sm:gap-8 sm:p-8">
          <p className="kicker text-muted">The ask</p>
          <p className="text-base text-ink-2">
            <span className="display text-4xl text-ink">
              <span className="num">{usd(ask)}</span> a year
            </span>{" "}
            more in grants would make {target.school} cost no more than {cheapestBefore.school} over four years. The appeal letter below can
            ask for it.
          </p>
        </div>
      )}
    </section>
  );
}
