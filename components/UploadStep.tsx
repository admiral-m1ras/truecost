"use client";

import { useRef, useState, type DragEvent } from "react";
import { ACCEPT, MAX_FILES } from "@/lib/client/extract";
import { formatBytes, plural } from "@/lib/client/format";
import type { Letter } from "@/lib/client/types";
import { AlertIcon, ArrowRightIcon, CheckIcon, FileIcon, InfoIcon, RefreshIcon, UploadIcon, XIcon } from "./icons";
import { Badge, Button, Callout, Card, Spinner, cn } from "./ui";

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
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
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
              "h-full rounded-lg bg-ink transition-[width] duration-500",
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
    <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      <section>
        <p className="text-sm font-medium text-muted">Step 1 of 4</p>
        <h1 data-step-title tabIndex={-1} className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          See what each letter really costs.
        </h1>
        <p className="mt-4 max-w-xl text-base text-ink-2">
          Upload up to four financial aid letters. TrueCost separates grants from loans, adds the costs a letter leaves
          out, and shows what you pay over four years.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            if (!full) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "mt-8 flex cursor-pointer flex-col items-start gap-4 rounded-lg border-2 border-dashed bg-surface p-6 transition-colors",
            "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
            dragging ? "border-focus bg-info-bg" : "border-line-strong hover:border-ink-2",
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
          <span className="flex size-10 items-center justify-center rounded-lg bg-neutral-bg text-ink-2">
            <UploadIcon className="size-5" />
          </span>
          <span>
            <span className="block text-base font-semibold">
              {full ? `You've added ${MAX_FILES} letters` : "Drop your letters here, or choose files"}
            </span>
            <span className="mt-1 block text-sm text-muted">
              PDF, PNG, JPG, WebP or .txt · up to {MAX_FILES} files. A phone photo or a portal screenshot works. HEIC
              doesn&apos;t: send a JPEG or take a screenshot.
            </span>
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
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
          <div className="mt-8">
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
              <Button onClick={onContinue} disabled={ready === 0} loading={busy}>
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

      <aside className="space-y-6 lg:pt-10" aria-label="About TrueCost">
        <Card className="p-6">
          <h2 className="text-base font-semibold">Why a letter can&apos;t be trusted at face value</h2>
          <p className="mt-2 text-sm text-ink-2">
            The U.S. Government Accountability Office found that 91% of colleges understate what you pay, or don&apos;t
            say at all. Loans get listed next to grants, and housing and books go missing.
          </p>
          <a
            href="https://www.gao.gov/products/gao-23-104708"
            target="_blank"
            rel="noreferrer noopener"
            className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-info underline underline-offset-2"
          >
            GAO-23-104708, 2022
          </a>
        </Card>
        <div>
          <h2 className="text-base font-semibold">What you get</h2>
          <ol className="mt-3 space-y-3 text-sm text-ink-2">
            <li className="flex gap-3">
              <Badge tone="neutral" className="mt-0.5">1</Badge>
              <span>Every line of the letter, so you can fix what we misread.</span>
            </li>
            <li className="flex gap-3">
              <Badge tone="neutral" className="mt-0.5">2</Badge>
              <span>Gifts, work-study and loans told apart, with the reason behind each flag.</span>
            </li>
            <li className="flex gap-3">
              <Badge tone="neutral" className="mt-0.5">3</Badge>
              <span>Colleges side by side: real price per year, over four years, and the debt left at the end.</span>
            </li>
          </ol>
        </div>
        <p className="text-sm text-muted">
          We don&apos;t keep your letters. Each file is read once to pull out its numbers.
        </p>
      </aside>
    </div>
  );
}
