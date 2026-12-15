"use client";

import { validateEntry } from "@/lib/client/entries";
import type { AnalysisBundle } from "@/lib/client/analyze";
import type { OfferEntry } from "@/lib/client/types";
import { ArrowLeftIcon, ArrowRightIcon, InfoIcon } from "./icons";
import { OfferEditor } from "./OfferEditor";
import { Button, Callout } from "./ui";

interface Props {
  entries: OfferEntry[];
  bundle: AnalysisBundle;
  onChange: (id: string, update: (entry: OfferEntry) => OfferEntry) => void;
  onRemove: (id: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function ReviewStep({ entries, bundle, onChange, onRemove, onBack, onContinue }: Props) {
  const issues = entries.map((e) => ({ entry: e, issues: validateEntry(e) }));
  const blocking = issues.filter((i) => !i.issues.ok);
  const editedPreview = entries.some((e) => bundle.byId[e.id]?.edited);

  return (
    <div>
      <p className="text-sm font-medium text-muted">Step 2 of 4</p>
      <h1 data-step-title tabIndex={-1} className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
        Check what we read.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-ink-2">
        Everything after this is calculated from the lines below, so a wrong amount here changes every result. Compare
        each one with your letter. Fix, add or remove lines.
      </p>

      {editedPreview && (
        <Callout tone="info" icon={<InfoIcon className="mt-0.5" />} title="Preview numbers" className="mt-6" role="status">
          The calculation engine isn&apos;t connected yet, so results for the demo colleges come from saved examples. Your
          edits won&apos;t change them until it is.
        </Callout>
      )}

      <div className="mt-8 space-y-6">
        {entries.map((entry, i) => (
          <OfferEditor
            key={entry.id}
            entry={entry}
            index={i}
            analysis={bundle.byId[entry.id]?.analysis ?? null}
            onChange={(update) => onChange(entry.id, update)}
            onRemove={() => onRemove(entry.id)}
          />
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-line pt-6">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Back to upload
        </Button>
        <Button onClick={onContinue} disabled={blocking.length > 0}>
          See the X-Ray <ArrowRightIcon />
        </Button>
        {blocking.length > 0 && (
          <p className="text-sm text-debt" role="status">
            {blocking[0].issues.messages[0]}
            {blocking.length > 1 || blocking[0].issues.messages.length > 1 ? " More fixes are marked above." : ""}
          </p>
        )}
      </div>
    </div>
  );
}
