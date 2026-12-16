"use client";

import { validateEntry } from "@/lib/client/entries";
import type { AnalysisBundle } from "@/lib/client/analyze";
import type { OfferEntry } from "@/lib/client/types";
import { ArrowLeftIcon, ArrowRightIcon } from "./icons";
import { OfferEditor } from "./OfferEditor";
import { Button, StepHeader } from "./ui";

interface Props {
  entries: OfferEntry[];
  bundle: AnalysisBundle;
  onChange: (id: string, update: (entry: OfferEntry) => OfferEntry) => void;
  onRemove: (id: string) => void;
  onBack: () => void;
  onContinue: () => void;
  /** Opens the short version of the results (the story). */
  onResults: () => void;
}

export function ReviewStep({ entries, bundle, onChange, onRemove, onBack, onContinue, onResults }: Props) {
  const issues = entries.map((e) => ({ entry: e, issues: validateEntry(e) }));
  const blocking = issues.filter((i) => !i.issues.ok);

  return (
    <div>
      <StepHeader step={2} label="Review" title="Check what we read.">
        Everything after this is calculated from the lines below, so a wrong amount here changes every result. Compare
        each one with your letter. Fix, add or remove lines.
      </StepHeader>

      <div className="mt-12 space-y-6">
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

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Back to upload
        </Button>
        <Button onClick={onResults} disabled={blocking.length > 0} variant="accent" size="lg">
          Show my results <ArrowRightIcon />
        </Button>
        <Button onClick={onContinue} disabled={blocking.length > 0} variant="ghost">
          Or see every line first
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
