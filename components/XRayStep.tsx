"use client";

import { useState } from "react";
import type { AnalysisBundle } from "@/lib/client/analyze";
import type { OfferEntry } from "@/lib/client/types";
import { ArrowLeftIcon, ArrowRightIcon } from "./icons";
import { Button, Callout, Segmented, StepHeader } from "./ui";
import { XRayCard } from "./XRayCard";

interface Props {
  entries: OfferEntry[];
  bundle: AnalysisBundle;
  onBack: () => void;
  onContinue: () => void;
}

export function XRayStep({ entries, bundle, onBack, onContinue }: Props) {
  const [picked, setPicked] = useState<string>(entries[0]?.id ?? "");
  const entry = entries.find((e) => e.id === picked) ?? entries[0];
  const result = entry ? bundle.byId[entry.id] : undefined;

  return (
    <div>
      <StepHeader step={3} label="X-Ray" title="X-Ray of each letter.">
        Green is money you keep. Amber is a paycheck for work. Red is debt. Each flag says what we found and where the
        rule comes from.
      </StepHeader>

      {entries.length > 1 && (
        <Segmented
          className="mt-10"
          label="Choose a college"
          value={entry?.id ?? ""}
          onChange={setPicked}
          options={entries.map((e) => ({ value: e.id, label: e.school || e.fileName }))}
        />
      )}

      <div className="mt-6">
        {entry && result?.analysis ? (
          <XRayCard entry={entry} analysis={result.analysis} />
        ) : (
          <Callout tone="warn" title="We can't show this letter yet">
            {result?.message ?? "There is nothing to show yet."}
          </Callout>
        )}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Back to review
        </Button>
        <Button onClick={onContinue} disabled={bundle.list.length === 0} variant="accent">
          Compare colleges <ArrowRightIcon />
        </Button>
      </div>
    </div>
  );
}
