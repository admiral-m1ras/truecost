"use client";

import { useState } from "react";
import type { AnalysisBundle } from "@/lib/client/analyze";
import type { OfferEntry } from "@/lib/client/types";
import { ArrowLeftIcon, ArrowRightIcon, InfoIcon } from "./icons";
import { Button, Callout, Segmented } from "./ui";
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
      <p className="text-sm font-medium text-muted">Step 3 of 4</p>
      <h1 data-step-title tabIndex={-1} className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
        X-Ray of each letter.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-ink-2">
        Green is money you keep. Amber is a paycheck for work. Red is debt. Each flag says what we found and where the
        rule comes from.
      </p>

      {entries.length > 1 && (
        <Segmented
          className="mt-6"
          label="Choose a college"
          value={entry?.id ?? ""}
          onChange={setPicked}
          options={entries.map((e) => ({ value: e.id, label: e.school || e.fileName }))}
        />
      )}

      {result?.source === "preview" && (
        <Callout tone="info" icon={<InfoIcon className="mt-0.5" />} title="Preview numbers" className="mt-6" role="status">
          The calculation engine isn&apos;t connected yet. These figures are the saved result for this demo college
          {result.edited ? ", and they don't follow the edits you made in Review" : ""}.
        </Callout>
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

      <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-line pt-6">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Back to review
        </Button>
        <Button onClick={onContinue} disabled={bundle.list.length === 0}>
          Compare colleges <ArrowRightIcon />
        </Button>
      </div>
    </div>
  );
}
