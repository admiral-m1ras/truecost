"use client";

import type { Step } from "@/lib/client/types";
import { cn } from "./ui";

const STEPS: { id: Step; label: string }[] = [
  { id: "upload", label: "Upload" },
  { id: "review", label: "Review" },
  { id: "xray", label: "X-Ray" },
  { id: "compare", label: "Compare" },
];

export function Stepper({
  current,
  reachable,
  onGo,
}: {
  current: Step;
  /** Steps the user may open right now. */
  reachable: Record<Step, boolean>;
  onGo: (step: Step) => void;
}) {
  return (
    <nav aria-label="Progress">
      <ol className="grid grid-cols-4 border-b border-line">
        {STEPS.map((s, i) => {
          const active = s.id === current;
          const enabled = reachable[s.id];
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                onClick={() => onGo(s.id)}
                className={cn(
                  "-mb-px flex h-12 w-full items-center justify-center gap-2 border-b-2 text-sm transition-colors",
                  active ? "border-ink font-semibold text-ink" : "border-transparent font-medium",
                  !active && enabled && "text-muted hover:text-ink",
                  !enabled && "cursor-not-allowed text-muted/50",
                )}
              >
                <span className="num hidden text-xs sm:inline">{i + 1}</span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
