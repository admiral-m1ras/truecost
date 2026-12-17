"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { usd, usdPerMonth } from "@/lib/client/format";
import type { StoryCard, StoryTheme } from "@/lib/client/story";
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from "./icons";
import { Button, CountUp, cn } from "./ui";

/** How long a card stays before the next one, unless paused. */
const CARD_MS = 7000;

export type StoryExit = "compare" | "negotiate" | "xray";

const THEME: Record<StoryTheme, { box: string; hl: string; soft: string }> = {
  night: { box: "bg-night text-cream", hl: "text-accent", soft: "text-cream-2" },
  paper: { box: "bg-paper text-ink", hl: "text-accent", soft: "text-muted" },
  accent: { box: "bg-accent text-night", hl: "text-cream", soft: "text-night/70" },
  blue: { box: "bg-info text-cream", hl: "text-[#ffc9b5]", soft: "text-cream/70" },
  green: { box: "bg-gift text-cream", hl: "text-gift-bg", soft: "text-cream/75" },
};

const prefersStill = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function Money({ value, delay = 250 }: { value: number; delay?: number }) {
  return <CountUp value={Math.round(value)} format={usd} delay={delay} className="num" />;
}

function Title({ children }: { children: ReactNode }) {
  return (
    <h2 className="display enter text-[2.6rem] leading-[1.02] sm:text-7xl lg:text-[5.75rem]" style={d(80)}>
      {children}
    </h2>
  );
}

function Sub({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("enter mt-6 max-w-2xl text-lg leading-snug sm:mt-8 sm:text-2xl", className)} style={d(450)}>
      {children}
    </p>
  );
}

function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("kicker enter mb-6 sm:mb-8", className)} style={d(0)}>
      {children}
    </p>
  );
}

function Body({ card, onExit }: { card: StoryCard; onExit: (to: StoryExit) => void }) {
  const t = THEME[card.theme];
  const hl = (node: ReactNode) => <span className={t.hl}>{node}</span>;

  switch (card.kind) {
    case "intro":
      return (
        <>
          <Kicker className={t.soft}>Your aid letters, decoded</Kicker>
          <Title>
            We read {card.schools.length === 1 ? "your letter" : `your ${card.schools.length} letters`}. Here&apos;s what
            they don&apos;t {hl("say")}.
          </Title>
          <ul className="enter mt-8 flex flex-wrap gap-2" style={d(500)}>
            {card.schools.map((s, n) => (
              <li key={`${n}-${s}`} className="rounded-full border px-4 py-1.5 text-sm" style={{ borderColor: "color-mix(in srgb, currentColor 30%, transparent)" }}>
                {s}
              </li>
            ))}
          </ul>
        </>
      );
    case "looks":
      return (
        <>
          <Kicker className={t.soft}>On paper</Kicker>
          <Title>
            {card.school} looks cheapest: {hl(<Money value={card.stated} />)} a year.
          </Title>
          <Sub className={t.soft}>The lowest &ldquo;you pay&rdquo; of your {card.count} letters. Let&apos;s check it.</Sub>
        </>
      );
    case "loans":
      return (
        <>
          <Kicker className={t.soft}>The catch</Kicker>
          <Title>
            {hl(<Money value={card.loans} />)} of its &ldquo;aid&rdquo; is loans.
          </Title>
          <Sub className={t.soft}>
            {card.school} counts them as aid. Loans are paid back, with interest.
            {card.parent > 0 && <> {usd(card.parent)} a year of it is a loan in your parents&apos; name.</>}
          </Sub>
        </>
      );
    case "missing":
      return (
        <>
          <Kicker className={t.soft}>What&apos;s left out</Kicker>
          <Title>
            The letter skips {hl(<Money value={card.amount} />)} a year of living costs.
          </Title>
          <Sub className={t.soft}>
            No {card.lines.length > 1 ? `${card.lines.slice(0, -1).join(", ")} or ${card.lines[card.lines.length - 1]}` : card.lines[0]}. We
            added typical amounts.
          </Sub>
        </>
      );
    case "real":
      return (
        <>
          <Kicker className={t.soft}>The real price</Kicker>
          <Title>
            {card.stated !== null && card.gap >= 100 && (
              <>
                Not <span className="strike">{usd(card.stated)}</span>.{" "}
              </>
            )}
            {hl(<Money value={card.real} delay={card.gap >= 100 ? 900 : 250} />)} a year.
          </Title>
          <Sub className={t.soft}>
            {card.gap >= 100 ? `That's ${usd(card.gap)} a year more than the letter says. ` : ""}Full cost minus grants only, the way
            the GAO says to count it.
          </Sub>
        </>
      );
    case "fourYears": {
      const max = Math.max(...card.rows.map((r) => r.total), 1);
      return (
        <>
          <Kicker className={t.soft}>Four years</Kicker>
          <Title>
            {card.extra >= 1 ? (
              <>
                Over four years, {card.school} costs {hl(<Money value={card.extra} />)} more.
              </>
            ) : (
              <>Over four years, {card.school} costs the least.</>
            )}
          </Title>
          <ul className="mt-8 space-y-4 sm:mt-10" aria-label="Four-year net price">
            {card.rows.map((r, n) => (
              <li key={r.id} className="enter" style={d(400 + n * 120)}>
                <div className="flex items-baseline justify-between gap-4 text-sm sm:text-base">
                  <span className={cn("truncate", r.focus ? "" : t.soft)}>{r.school}</span>
                  <span className={cn("num shrink-0", r.focus ? "" : t.soft)}>{usd(r.total)}</span>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full sm:h-4" style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}>
                  <div
                    className={cn("bar-grow h-full rounded-full", r.focus ? "bg-accent" : r.cheapest ? "bg-gift-bg" : "bg-cream-2/60")}
                    style={{ width: `${(r.total / max) * 100}%`, animationDelay: `${500 + n * 120}ms` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      );
    }
    case "parents":
      return (
        <>
          <Kicker className={t.soft}>Who pays</Kicker>
          <Title>Your parents would owe {hl(<Money value={card.debt} />)}.</Title>
          <Sub className={t.soft}>
            That&apos;s {usdPerMonth(card.monthly)} for {card.years} years. A Parent PLUS loan is their debt, not yours.
          </Sub>
        </>
      );
    case "winner":
      return (
        <>
          <Kicker className={t.soft}>The real cheapest</Kicker>
          <Title>
            It&apos;s {card.school}: {hl(<Money value={card.total} />)} for four years.
          </Title>
          <Sub className={t.soft}>
            {card.honest ? "Its letter was honest: what it says is what you pay." : "Even after the costs its letter leaves out."}
          </Sub>
        </>
      );
    case "ask":
      return (
        <>
          <Kicker className={t.soft}>What you can do</Kicker>
          <Title>
            Ask {card.school} for {hl(<Money value={card.ask} />)} more a year.
          </Title>
          <Sub className={t.soft}>That much in grants would make it cost no more than {card.cheapest}. We&apos;ll write the letter.</Sub>
          <div className="enter mt-10 flex flex-wrap gap-3" style={d(700)}>
            <Button size="lg" variant="primary" onClick={() => onExit("negotiate")}>
              Draft the appeal letter <ArrowRightIcon />
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onExit("compare")}>
              See the full comparison
            </Button>
          </div>
        </>
      );
    case "end":
      return (
        <>
          <Kicker className={t.soft}>That&apos;s the short version</Kicker>
          <Title>Every line, flag and source is {hl("one tap away")}.</Title>
          <div className="enter mt-10 flex flex-wrap gap-3" style={d(500)}>
            <Button size="lg" variant="primary" onClick={() => onExit("compare")}>
              See the full results <ArrowRightIcon />
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onExit("xray")}>
              See every line
            </Button>
          </div>
        </>
      );
  }
}

/**
 * Full-screen results, one fact per card. Tap the right side (or →, Space) for the next card, the left
 * side (or ←) for the previous one, hold to pause, Esc to leave. Cards move on by themselves unless paused;
 * with reduced motion they wait for a tap.
 */
export function Story({ cards, onExit }: { cards: StoryCard[]; onExit: (to: StoryExit) => void }) {
  const [index, setIndex] = useState(0);
  // With reduced motion nothing moves on by itself: no timer, no Play button, a tap goes on.
  const [still] = useState(prefersStill);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const press = useRef<{ t: number; x: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const last = index === cards.length - 1;
  const card = cards[index];
  const next = useCallback(() => setIndex((n) => Math.min(n + 1, cards.length - 1)), [cards.length]);
  const prev = useCallback(() => setIndex((n) => Math.max(n - 1, 0)), []);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const onControl = (e.target as HTMLElement | null)?.closest?.("button, a");
      if (e.key === "Tab") {
        // aria-modal: Tab cycles through the story's own buttons, never the page hidden behind it.
        const own = [...(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]") ?? [])];
        if (!own.length) return;
        const at = own.indexOf(document.activeElement as HTMLElement);
        const to = e.shiftKey ? (at <= 0 ? own.length - 1 : at - 1) : at === -1 || at === own.length - 1 ? 0 : at + 1;
        e.preventDefault();
        own[to].focus();
      } else if (e.key === "Escape") onExit("compare");
      else if (e.key === "ArrowRight" || (e.key === " " && !onControl)) {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onExit]);

  if (!card) return null;
  const t = THEME[card.theme];

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    press.current = { t: performance.now(), x: e.clientX };
    setHolding(true);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    setHolding(false);
    const p = press.current;
    press.current = null;
    if (!p || performance.now() - p.t > 350) return; // a long press was a pause, not a tap
    if (p.x < e.currentTarget.getBoundingClientRect().width * 0.3) prev();
    else next();
  };

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label="Your results, one card at a time"
      tabIndex={-1}
      className={cn("grain fixed inset-0 z-50 flex flex-col outline-none", t.box)}
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-4 sm:px-8 sm:pt-6">
        <div className="flex gap-1.5" aria-hidden>
          {cards.map((c, n) => (
            <div key={c.id} className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, currentColor 22%, transparent)" }}>
              {n < index || (n === index && last) ? (
                <div className="h-full w-full rounded-full bg-current" />
              ) : n === index && !still ? (
                <div
                  key={`fill-${index}`}
                  className="story-fill h-full w-full rounded-full bg-current"
                  style={{ animationDuration: `${CARD_MS}ms`, animationPlayState: paused || holding ? "paused" : "running" }}
                  onAnimationEnd={next}
                />
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-4">
          <span className="font-display text-2xl">
            True<em className={card.theme === "accent" ? "text-cream" : "text-accent"}>Cost</em>
          </span>
          <div className="flex items-center gap-2">
            <span className={cn("num mr-2 text-sm", t.soft)}>
              {String(index + 1).padStart(2, "0")} / {String(cards.length).padStart(2, "0")}
            </span>
            {!last && !still && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="h-9 rounded-full px-4 text-sm font-medium"
                style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}
              >
                {paused ? "Play" : "Pause"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onExit("compare")}
              aria-label="Close and see the full results"
              className="grid size-9 place-items-center rounded-full"
              style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}
            >
              <XIcon />
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex-1 cursor-pointer select-none" onPointerDown={down} onPointerUp={up} onPointerCancel={() => setHolding(false)}>
        <div className="mx-auto flex h-full w-full max-w-[1200px] flex-col justify-center overflow-y-auto px-6 py-8 sm:px-8 lg:px-16" aria-live="polite">
          <div key={card.id} className="max-w-5xl">
            <Body card={card} onExit={onExit} />
          </div>
        </div>
      </div>

      <div className={cn("mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4 px-4 pb-5 text-sm sm:px-8 sm:pb-8", t.soft)}>
        <button type="button" onClick={prev} disabled={index === 0} className="inline-flex items-center gap-2 disabled:opacity-0">
          <ArrowLeftIcon /> Back
        </button>
        {!last ? (
          <button type="button" onClick={next} className="inline-flex items-center gap-2 font-medium">
            Tap to go on <ArrowRightIcon />
          </button>
        ) : (
          <button type="button" onClick={() => onExit("compare")} className="font-medium">
            Skip to the full results
          </button>
        )}
      </div>
    </div>
  );
}
