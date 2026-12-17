"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeEntries } from "@/lib/client/analyze";
import { buildStory } from "@/lib/client/story";
import { validateEntry } from "@/lib/client/entries";
import type { Step } from "@/lib/client/types";
import { doneEntries, useLetters } from "@/lib/client/useLetters";
import { CompareStep } from "./CompareStep";
import { ReviewStep } from "./ReviewStep";
import { Stepper } from "./Stepper";
import { Story, type StoryExit } from "./Story";
import { UploadStep } from "./UploadStep";
import { Wordmark } from "./ui";
import { XRayStep } from "./XRayStep";

const REPO_URL = "https://github.com/admiral-m1ras/truecost";

/** Fades blocks marked data-reveal in as they scroll into view, including blocks added later. */
function useReveal(key: string) {
  useEffect(() => {
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (records) => {
        for (const r of records) {
          if (r.isIntersecting) {
            r.target.setAttribute("data-shown", "");
            io.unobserve(r.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    const scan = () =>
      document.querySelectorAll("[data-reveal]:not([data-shown])").forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          io.observe(el);
        }
      });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [key]);
}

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
  const [storyOpen, setStoryOpen] = useState(false);
  const story = useMemo(() => (bundle.comparison ? buildStory(bundle.list, bundle.comparison) : []), [bundle]);

  const reachable: Record<Step, boolean> = {
    upload: true,
    review: entries.length > 0,
    xray: valid,
    compare: valid,
  };
  // A saved step is only honoured while its screen still has something to show.
  const step: Step = reachable[savedStep] ? savedStep : "upload";

  useReveal(step);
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
    // While the story is open it keeps the focus; it hands it back when it closes.
    if (!document.querySelector('[role="dialog"]')) document.querySelector<HTMLElement>("[data-step-title]")?.focus({ preventScroll: true });
  }, [step]);

  function openStory() {
    setStep("compare");
    setStoryOpen(true);
  }
  function exitStory(to: StoryExit) {
    setStoryOpen(false);
    setStep(to === "xray" ? "xray" : "compare");
    // After the screen behind the story has rendered: land on its title, or on the appeal panel.
    setTimeout(() => {
      if (to === "negotiate") {
        document.getElementById("negotiate-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
        document.getElementById("negotiate-draft")?.focus({ preventScroll: true });
      } else document.querySelector<HTMLElement>("[data-step-title]")?.focus({ preventScroll: true });
    }, 120);
  }

  return (
    <div className="flex min-h-screen flex-col">
      {storyOpen && valid && story.length > 0 && <Story cards={story} onExit={exitStory} />}
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-20 w-full max-w-[1200px] items-center justify-between gap-6 px-4 sm:px-8">
          <button type="button" onClick={() => setStep("upload")} className="shrink-0" aria-label="TrueCost, back to upload">
            <Wordmark />
          </button>
          <Stepper current={step} reachable={reachable} onGo={(s) => reachable[s] && setStep(s)} />
        </div>
      </header>

      <main key={step} className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-10 pb-16 sm:px-8 sm:pt-14">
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
              openStory();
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
            onResults={openStory}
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
            onStory={() => setStoryOpen(true)}
          />
        )}
      </main>

      <footer className="grain overflow-hidden bg-night text-cream">
        <div className="mx-auto w-full max-w-[1200px] px-4 pt-16 pb-8 sm:px-8">
          <div className="grid gap-10 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <p className="display max-w-xl text-4xl sm:text-5xl">
              Know what college really costs, <em className="text-accent">before May 1.</em>
            </p>
            <div className="grid grid-cols-2 gap-6 text-sm">
              <div>
                <p className="kicker text-cream-2">Method</p>
                <ul className="mt-3 space-y-2">
                  <li>
                    <a className="underline-offset-4 hover:underline" href="https://www.gao.gov/products/gao-23-104708" target="_blank" rel="noreferrer noopener">
                      GAO-23-104708
                    </a>
                  </li>
                  <li>
                    <a className="underline-offset-4 hover:underline" href="https://studentaid.gov/understand-aid/types" target="_blank" rel="noreferrer noopener">
                      Federal Student Aid
                    </a>
                  </li>
                  <li>
                    <a className="underline-offset-4 hover:underline" href="https://collegescorecard.ed.gov/" target="_blank" rel="noreferrer noopener">
                      College Scorecard
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <p className="kicker text-cream-2">Project</p>
                <ul className="mt-3 space-y-2">
                  <li>
                    <a className="underline-offset-4 hover:underline" href={REPO_URL} target="_blank" rel="noreferrer noopener">
                      Source on GitHub
                    </a>
                  </li>
                  <li>
                    <a className="underline-offset-4 hover:underline" href={`${REPO_URL}/tree/main/eval`} target="_blank" rel="noreferrer noopener">
                      Benchmark, 60 letters
                    </a>
                  </li>
                  <li className="text-cream-2">Built for LaunchHacks V</li>
                </ul>
              </div>
            </div>
          </div>
          <p aria-hidden="true" className="display mt-16 text-[22vw] leading-[0.8] tracking-tight text-cream/90 sm:text-[17vw] lg:text-[13.5rem]">
            True<em className="text-accent">Cost</em>
          </p>
          <div className="mt-8 flex flex-col gap-2 border-t border-night-line pt-6 text-sm text-cream-2 sm:flex-row sm:justify-between">
            <p>TrueCost explains financial aid offers. It isn&apos;t financial advice.</p>
            <p>We don&apos;t keep your letters.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
