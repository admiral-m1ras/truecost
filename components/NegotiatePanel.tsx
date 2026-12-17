"use client";

import { useState } from "react";
import type { Comparison, NegotiateResponse, OfferAnalysis } from "@/lib/contracts";
import { usd } from "@/lib/client/format";
import { copyText, downloadText, requestLetter } from "@/lib/client/negotiate";
import { matchAsk } from "@/lib/engine";
import { Field, SelectInput, TextInput } from "./fields";
import { AlertIcon, CheckIcon, CopyIcon, DownloadIcon, InfoIcon } from "./icons";
import { Badge, Button, Callout, Card } from "./ui";

interface Props {
  analyses: OfferAnalysis[];
  comparison: Comparison;
  /** The college to write to, shared with What if. */
  targetId: string;
  onTargetChange: (id: string) => void;
}

/** Appeal letter for one college, built from the other offers. The server writes every number. */
export function NegotiatePanel({ analyses, comparison, targetId, onTargetChange }: Props) {
  const [major, setMajor] = useState("");
  const [circumstance, setCircumstance] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ forId: string; data: NegotiateResponse } | null>(null);
  const [letter, setLetter] = useState("");
  const [copied, setCopied] = useState(false);

  const target = analyses.find((a) => a.id === targetId) ?? analyses[0];
  const ask = matchAsk(target, comparison);
  const cheapest = analyses.find((a) => a.id === comparison.cheapestId);
  const letterSchool = (result && analyses.find((a) => a.id === result.forId)?.school) ?? target.school;
  const fileBase = `appeal-${letterSchool.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

  async function draft() {
    setLoading(true);
    setError(null);
    const res = await requestLetter({
      target,
      competitors: analyses.filter((a) => a.id !== target.id),
      student: { major: major.trim() || undefined, circumstance: circumstance.trim() || undefined },
    });
    setLoading(false);
    if (res.ok) {
      setResult({ forId: target.id, data: res.data });
      setLetter(res.data.letter);
    } else {
      setError(res.message);
    }
  }

  async function copy() {
    if (await copyText(letter)) {
      setError(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Copying isn't available in this browser. Select the text and copy it by hand.");
    }
  }

  return (
    <section aria-labelledby="negotiate-title" className="mt-20" data-reveal>
      <p className="kicker text-muted">Negotiate</p>
      <h2 id="negotiate-title" className="display mt-3 text-4xl sm:text-5xl">
        Ask for more aid
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        Colleges can review an offer when a family shows a better one. Pick the college you&apos;d like to write to. The
        letter cites your other offers, and TrueCost works out every number in it.
      </p>

      <Card className="mt-4 p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Write to">
            {({ id }) => (
              <SelectInput id={id} value={target.id} onChange={(e) => onTargetChange(e.target.value)}>
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.school}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="Intended major (optional)">
            {({ id }) => <TextInput id={id} value={major} onChange={(e) => setMajor(e.target.value)} placeholder="e.g. Nursing" />}
          </Field>
          <Field label="Anything the college should know (optional)" className="sm:col-span-2" hint="A change in family income, a medical cost, a job loss.">
            {({ id, describedBy }) => (
              <TextInput id={id} aria-describedby={describedBy} value={circumstance} onChange={(e) => setCircumstance(e.target.value)} />
            )}
          </Field>
        </div>
        {ask > 0 && cheapest && (
          <p className="mt-4 text-sm text-ink-2">
            The letter will ask whether <span className="num font-semibold text-ink">{usd(ask)}</span> more a year in grants is possible: that
            is what would make {target.school} cost no more than {cheapest.school} over four years.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Button id="negotiate-draft" onClick={draft} loading={loading} variant="accent">
            {loading ? "Drafting…" : result ? "Draft it again" : "Draft the appeal letter"}
          </Button>
          <p className="text-sm text-muted">Public universities rarely change aid because of a competing offer. Private colleges are likelier to.</p>
        </div>

        {error && (
          <Callout tone="error" icon={<AlertIcon className="mt-0.5 text-debt" />} className="mt-4" role="alert">
            {error}
          </Callout>
        )}

        {result && (
          <div className="mt-6 border-t border-line pt-6" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold">Letter to {analyses.find((a) => a.id === result.forId)?.school ?? target.school}</h3>
              {result.data.mock && <Badge tone="neutral">Template draft</Badge>}
            </div>
            {result.forId !== target.id && (
              <Callout tone="info" icon={<InfoIcon className="mt-0.5" />} className="mt-3">
                You changed the college. Draft again to write to {target.school}.
              </Callout>
            )}
            <label htmlFor="letter-text" className="sr-only">
              Appeal letter, editable
            </label>
            <textarea
              id="letter-text"
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              rows={16}
              className="mt-3 w-full rounded-lg border border-line-strong bg-surface p-3 text-sm leading-relaxed text-ink"
            />
            <p className="mt-1 text-xs text-muted">
              Edit it freely and add your name where the letter says [Your name].{" "}
              {result.data.factsUsed.length > 0 && `${result.data.factsUsed.length} figures in it come from the comparison above.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Button variant="secondary" onClick={copy}>
                {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy"}
              </Button>
              <Button variant="secondary" onClick={() => downloadText(`${fileBase}.txt`, letter)}>
                <DownloadIcon /> Download .txt
              </Button>
            </div>

            {result.data.questions.length > 0 && (
              <div className="mt-6">
                <h3 className="text-base font-semibold">Questions for the financial aid office</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
                  {result.data.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
