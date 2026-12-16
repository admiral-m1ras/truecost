"use client";

import { useRef, useState, type DragEvent } from "react";
import { ACCEPT, MAX_FILES } from "@/lib/client/extract";
import { formatBytes, plural } from "@/lib/client/format";
import type { Letter } from "@/lib/client/types";
import { AlertIcon, ArrowRightIcon, CheckIcon, FileIcon, InfoIcon, RefreshIcon, UploadIcon, XIcon } from "./icons";
import { Button, Callout, Card, CountUp, Spinner, cn } from "./ui";
import { usd } from "@/lib/client/format";

const FACTS = [
  "91% of colleges understate the net price or leave it out · GAO-23-104708",
  "Loans are listed next to grants as “aid”",
  "Housing, books and transport go missing from the bill",
  "Net price = cost of attendance minus grants only",
  "New Parent PLUS loans: $20,000 a year, $65,000 in total",
  "Work-study is a paycheck, not a discount",
];

const HOW = [
  { n: "01", title: "Read", text: "A model on Adaption pulls every line out of a PDF, a phone photo or pasted text, with the quote it came from." },
  { n: "02", title: "Sort", text: "A rules engine, not the AI, tells grants from work-study and loans, and adds the costs the letter left out." },
  { n: "03", title: "Compare", text: "Real price per year, over four years, and the debt left at the end. Then an appeal letter with your numbers." },
];

function Hero({ onSamples, onPick }: { onSamples: () => void; onPick: () => void }) {
  return (
    <section className="grain enter overflow-hidden rounded-[28px] bg-night text-cream" aria-labelledby="hero-title">
      <div className="px-6 pt-8 pb-10 sm:px-12 sm:pt-12 sm:pb-14 lg:px-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="kicker text-cream-2">Financial aid letters, decoded</p>
          <p className="kicker text-cream-2">Sample: Whitmore University · synthetic letter</p>
        </div>
        <h1 id="hero-title" data-step-title tabIndex={-1} className="display mt-10 text-[3.25rem] sm:mt-16 sm:text-7xl lg:text-[7.5rem]">
          The letter says <span className="strike text-cream-2">$15,500</span>.
          <br />
          You&apos;ll pay{" "}
          <em className="text-accent">
            <CountUp value={55500} format={usd} delay={1300} duration={1400} />
          </em>{" "}
          a year.
        </h1>
        <div className="mt-10 grid items-end gap-8 sm:mt-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <p className="max-w-xl text-lg leading-relaxed text-cream-2">
            TrueCost reads your college financial aid letters, separates real grants from loans, adds the costs a letter
            leaves out, and shows what each college costs over four years.
          </p>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Button variant="accent" size="lg" onClick={onSamples}>
              Try with sample letters <ArrowRightIcon className="transition-transform duration-200 group-hover/btn:translate-x-0.5" />
            </Button>
            <Button variant="outline-light" size="lg" onClick={onPick}>
              <UploadIcon /> Upload your letters
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Ticker() {
  const row = [...FACTS, ...FACTS];
  return (
    <div className="relative mt-6 overflow-hidden border-y border-line py-4" aria-hidden="true">
      <div className="marquee gap-10">
        {row.map((f, i) => (
          <span key={i} className="kicker flex shrink-0 items-center gap-10 text-ink-2">
            {f}
            <span className="size-1.5 rounded-full bg-accent" />
          </span>
        ))}
      </div>
    </div>
  );
}

interface Props {
  letters: Letter[];
  notice: string | null;
  onFiles: (files: File[]) => void;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onSamples: () => void;
  onContinue: () => void;
}

const STAGE_TEXT: Record<Letter["status"], string> = {
  preparing: "Preparing the pages…",
  reading: "Reading the letter…",
  error: "",
  done: "",
};

function LetterRow({ letter, onRetry, onRemove }: { letter: Letter; onRetry: () => void; onRemove: () => void }) {
  const busy = letter.status === "preparing" || letter.status === "reading";
  const entry = letter.entry;
  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
            letter.status === "done" && "bg-gift-bg text-gift",
            letter.status === "error" && "bg-debt-bg text-debt",
            busy && "bg-neutral-bg text-ink-2",
          )}
        >
          {letter.status === "done" ? <CheckIcon /> : letter.status === "error" ? <AlertIcon /> : <FileIcon />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={letter.fileName}>
            {letter.fileName}
          </p>
          {busy && (
            <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
              <Spinner className="size-3.5" />
              {STAGE_TEXT[letter.status]}
              {letter.fileSize !== null && <span className="text-xs">· {formatBytes(letter.fileSize)}</span>}
            </p>
          )}
          {letter.status === "error" && <p className="mt-0.5 text-sm text-debt">{letter.message}</p>}
          {letter.status === "done" && entry && (
            <p className="mt-0.5 text-sm text-muted">
              {entry.school} · {plural(entry.items.length, "aid line")}
              {entry.origin === "sample" && " · sample letter"}
              {entry.origin === "upload" && entry.mock && " · demo extraction"}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {letter.status === "error" && letter.retryable && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshIcon /> Try again
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove ${letter.fileName}`} className="px-2">
            <XIcon />
          </Button>
        </div>
      </div>
      {busy && (
        <div className="mt-3 ml-11 h-1 overflow-hidden rounded-lg bg-line" role="progressbar" aria-label={`Reading ${letter.fileName}`}>
          <div
            className={cn(
              "h-full rounded-lg bg-accent transition-[width] duration-500",
              letter.status === "preparing" ? "w-1/4" : "progress-indeterminate w-1/4",
            )}
          />
        </div>
      )}
    </li>
  );
}

export function UploadStep({ letters, notice, onFiles, onRetry, onRemove, onClear, onSamples, onContinue }: Props) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const active = letters.filter((l) => l.status !== "error").length;
  const full = active >= MAX_FILES;
  const busy = letters.some((l) => l.status === "preparing" || l.status === "reading");
  const ready = letters.filter((l) => l.status === "done").length;

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    if (full) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFiles(files);
  }

  return (
    <div>
      <Hero onSamples={onSamples} onPick={() => inputRef.current?.click()} />
      <Ticker />

      <div className="mt-16 grid gap-12 lg:mt-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <section aria-labelledby="upload-title" data-reveal>
          <p className="kicker text-muted">Your letters</p>
          <h2 id="upload-title" className="display mt-3 text-4xl sm:text-5xl">
            Drop in every offer you got.
          </h2>
          <p className="mt-4 max-w-xl text-base text-ink-2">
            Up to four letters. TrueCost separates grants from loans, adds the costs a letter leaves out, and shows what you
            pay over four years.
          </p>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              if (!full) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "group mt-8 flex min-h-56 cursor-pointer flex-col justify-between gap-8 rounded-lg border-2 border-dashed bg-surface p-6 transition-colors duration-200 sm:p-8",
              "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
              dragging ? "border-accent bg-debt-bg" : "border-line-strong hover:border-ink",
              full && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT}
              disabled={full}
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length > 0) onFiles(files);
              }}
            />
            <span className="flex items-start justify-between gap-4">
              <span className="flex size-12 items-center justify-center rounded-full bg-ink text-cream transition-colors duration-200 group-hover:bg-accent">
                <UploadIcon className="size-5" />
              </span>
              <span className="kicker text-muted">PDF · PNG · JPG · WebP · TXT</span>
            </span>
            <span>
              <span className="display block text-3xl">
                {full ? `You've added ${MAX_FILES} letters` : "Drop your letters here, or choose files"}
              </span>
              <span className="mt-2 block text-sm text-muted">
                Up to {MAX_FILES} files. A phone photo or a portal screenshot works. HEIC doesn&apos;t: send a JPEG or take a
                screenshot.
              </span>
            </span>
          </label>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button onClick={onSamples} variant="primary">
              Try with sample letters
            </Button>
            <span className="text-sm text-muted">Three synthetic offers. Nothing is uploaded.</span>
          </div>

          {notice && (
            <Callout tone="warn" icon={<InfoIcon className="mt-0.5" />} className="mt-6" role="status">
              {notice}
            </Callout>
          )}

          {letters.length > 0 && (
            <div className="mt-10">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold">
                  Your letters{" "}
                  <span className="font-normal text-muted">
                    · {ready} of {active} ready
                  </span>
                </h2>
                <Button variant="ghost" size="sm" onClick={onClear}>
                  Start over
                </Button>
              </div>
              <Card className="mt-3">
                <ul className="divide-y divide-line" aria-live="polite">
                  {letters.map((l) => (
                    <LetterRow key={l.id} letter={l} onRetry={() => onRetry(l.id)} onRemove={() => onRemove(l.id)} />
                  ))}
                </ul>
              </Card>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button onClick={onContinue} disabled={ready === 0} loading={busy} size="lg">
                  {busy ? "Reading your letters…" : (
                    <>
                      Review {plural(ready, "letter")} <ArrowRightIcon />
                    </>
                  )}
                </Button>
                {busy && ready > 0 && (
                  <Button variant="ghost" onClick={onContinue}>
                    Continue with the {ready} that {ready === 1 ? "is" : "are"} ready
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>

        <aside aria-label="How TrueCost works" data-reveal>
          <p className="kicker text-muted">How it works</p>
          <ol className="mt-6 divide-y divide-line border-y border-line">
            {HOW.map((h) => (
              <li key={h.n} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-4 py-6">
                <span className="display text-4xl text-accent">{h.n}</span>
                <div>
                  <p className="text-base font-semibold">{h.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{h.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-muted">
            The U.S. Government Accountability Office found that 91% of colleges understate what you pay, or don&apos;t say at
            all.{" "}
            <a
              href="https://www.gao.gov/products/gao-23-104708"
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-ink underline underline-offset-4 hover:text-accent"
            >
              GAO-23-104708, 2022
            </a>
            . We don&apos;t keep your letters: each file is read once to pull out its numbers.
          </p>
        </aside>
      </div>

      <WhyNotChatbot />
    </div>
  );
}

/** eval/results.json, run of 15.12.2026: 60 synthetic letters, gemma-4-31b-it on Adaption for both columns. */
const VERSUS = [
  { label: "Exact net price", ours: "59", oursOf: "/ 60", theirs: "13", theirsOf: "/ 60", note: "To the dollar, by the GAO method." },
  { label: "Average error", ours: "$53", oursOf: "", theirs: "$11,577", theirsOf: "", note: "Per letter, per year." },
  {
    label: "Loans hidden in \u201cyou pay\u201d caught",
    ours: "25",
    oursOf: "/ 26",
    theirs: "0",
    theirsOf: "/ 26",
    note: "The model alone sees the loans, then repeats the letter\u2019s number anyway.",
  },
];

function WhyNotChatbot() {
  return (
    <section aria-labelledby="versus-title" className="mt-24 border-t border-line pt-12 lg:mt-32" data-reveal>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div>
          <p className="kicker text-muted">Why not just ask a chatbot?</p>
          <h2 id="versus-title" className="display mt-3 text-4xl sm:text-5xl lg:text-6xl">
            A chatbot repeats the letter&apos;s number. <em className="text-accent">That number is the problem.</em>
          </h2>
        </div>
        <p className="self-end text-base text-ink-2">
          We tested it on 60 aid letters with known answers: text, PDF and phone photos. Same model both times, Gemma&nbsp;4&nbsp;31B on
          Adaption. Once with a single prompt, once inside TrueCost, where the model only reads the lines and a rules engine does the
          math.
        </p>
      </div>

      <dl className="mt-12 grid gap-px overflow-hidden rounded-[20px] border border-line bg-line sm:grid-cols-3">
        {VERSUS.map((v) => (
          <div key={v.label} className="flex flex-col bg-surface p-6 sm:p-8">
            <dt className="kicker text-muted">{v.label}</dt>
            <dd className="mt-6 flex flex-1 flex-col">
              <span className="flex items-baseline gap-2">
                <span className="display num text-6xl text-ink">{v.ours}</span>
                {v.oursOf && <span className="num text-lg text-muted">{v.oursOf}</span>}
                <span className="ml-auto rounded-full bg-ink px-3 py-1 text-xs font-medium text-cream">TrueCost</span>
              </span>
              <span className="mt-4 flex items-baseline gap-2 border-t border-line pt-4 text-muted">
                <span className="display num text-4xl">{v.theirs}</span>
                {v.theirsOf && <span className="num text-base">{v.theirsOf}</span>}
                <span className="ml-auto rounded-full border border-line-strong px-3 py-1 text-xs font-medium">Model alone</span>
              </span>
              <span className="mt-4 text-sm text-ink-2">{v.note}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-muted">
        Synthetic letters with exact answers, run on 15 December 2026.{" "}
        <a
          href="https://github.com/admiral-m1ras/truecost/blob/main/eval/README.md"
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium text-ink underline underline-offset-4 hover:text-accent"
        >
          Method, data and the three misses
        </a>
        .
      </p>
    </section>
  );
}
