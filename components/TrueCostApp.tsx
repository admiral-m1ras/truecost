"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeEntries } from "@/lib/client/analyze";
import { validateEntry } from "@/lib/client/entries";
import type { Step } from "@/lib/client/types";
import { doneEntries, useLetters } from "@/lib/client/useLetters";
import { CompareStep } from "./CompareStep";
import { ReviewStep } from "./ReviewStep";
import { Stepper } from "./Stepper";
import { UploadStep } from "./UploadStep";
import { XRayStep } from "./XRayStep";

const STEP_KEY = "truecost:step:v1";
const STEP_IDS: Step[] = ["upload", "review", "xray", "compare"];

function restoreStep(): Step {
  try {
    const saved = window.sessionStorage.getItem(STEP_KEY);
    return STEP_IDS.find((s) => s === saved) ?? "upload";
  } catch {
    return "upload";
  }
}

export default function TrueCostApp() {
  const [savedStep, setStep] = useState<Step>(restoreStep);
  const { letters, notice, addFiles, retry, remove, clear, loadSamples, updateEntry } = useLetters();
  const entries = useMemo(() => doneEntries(letters), [letters]);
  const bundle = useMemo(() => analyzeEntries(entries), [entries]);
  const valid = entries.length > 0 && entries.every((e) => validateEntry(e).ok);

  const reachable: Record<Step, boolean> = {
    upload: true,
    review: entries.length > 0,
    xray: valid,
    compare: valid,
  };
  // A saved step is only honoured while its screen still has something to show.
  const step: Step = reachable[savedStep] ? savedStep : "upload";

  const mounted = useRef(false);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(STEP_KEY, step);
    } catch {
      // Storage blocked: the step just won't survive a reload.
    }
    // Move focus to the new screen's title so keyboard and screen-reader users land at the top.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    window.scrollTo({ top: 0 });
    document.querySelector<HTMLElement>("[data-step-title]")?.focus({ preventScroll: true });
  }, [step]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto w-full max-w-[1120px] px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          <p className="text-lg font-semibold tracking-tight">TrueCost</p>
          <p className="hidden text-sm text-muted sm:block">Financial aid letters, decoded</p>
        </div>
        <Stepper current={step} reachable={reachable} onGo={(s) => reachable[s] && setStep(s)} />
      </header>

      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {step === "upload" && (
          <UploadStep
            letters={letters}
            notice={notice}
            onFiles={addFiles}
            onRetry={retry}
            onRemove={remove}
            onClear={clear}
            onSamples={() => {
              loadSamples();
              setStep("compare");
            }}
            onContinue={() => setStep("review")}
          />
        )}
        {step === "review" && (
          <ReviewStep
            entries={entries}
            bundle={bundle}
            onChange={updateEntry}
            onRemove={remove}
            onBack={() => setStep("upload")}
            onContinue={() => setStep("xray")}
          />
        )}
        {step === "xray" && (
          <XRayStep entries={entries} bundle={bundle} onBack={() => setStep("review")} onContinue={() => setStep("compare")} />
        )}
        {step === "compare" && (
          <CompareStep
            entries={entries}
            bundle={bundle}
            onBack={() => setStep("xray")}
            onUpload={() => setStep("upload")}
            onReview={() => setStep("review")}
          />
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-1 px-4 py-6 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
          <p>TrueCost explains financial aid offers. It isn&apos;t financial advice.</p>
          <p>
            Method: GAO-23-104708 ·{" "}
            <a
              href="https://studentaid.gov/understand-aid/types"
              target="_blank"
              rel="noreferrer noopener"
              className="underline underline-offset-2 hover:text-ink"
            >
              Federal Student Aid
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
