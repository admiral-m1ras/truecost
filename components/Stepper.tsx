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
      <ol className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
        {STEPS.map((s, i) => {
          const active = s.id === current;
          const enabled = reachable[s.id];
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                aria-label={`${i + 1} ${s.label}`}
                onClick={() => onGo(s.id)}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-full px-3 text-sm transition-colors duration-200 sm:px-4",
                  active ? "bg-ink text-cream" : "font-medium",
                  !active && enabled && "text-ink-2 hover:bg-paper hover:text-ink",
                  !enabled && "cursor-not-allowed text-muted/50",
                )}
              >
                <span className={cn("num font-mono text-xs", active ? "text-accent" : "text-muted")}>{String(i + 1).padStart(2, "0")}</span>
                <span className={cn(active ? "font-medium" : "hidden md:inline")}>{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
