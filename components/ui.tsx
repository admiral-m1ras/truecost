"use client";

/** Shared building blocks. Containers are rounded-lg (16px), controls are pills; borders instead of shadows. */
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import type { Tone } from "@/lib/client/category";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export const TONE_CLASS: Record<Tone, string> = {
  gift: "border-gift-line bg-gift-bg text-gift",
  earned: "border-earned-line bg-earned-bg text-earned",
  debt: "border-debt-line bg-debt-bg text-debt",
  unknown: "border-line-strong bg-neutral-bg text-ink-2",
  neutral: "border-line bg-surface text-muted",
  info: "border-info-line bg-info-bg text-info",
};

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("size-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "accent" | "secondary" | "ghost" | "danger" | "light" | "outline-light";
  size?: "lg" | "md" | "sm";
  loading?: boolean;
};

const VARIANT: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "bg-ink text-cream hover:bg-night-2 disabled:hover:bg-ink",
  accent: "bg-accent text-white hover:bg-accent-2 disabled:hover:bg-accent",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink",
  ghost: "text-muted hover:bg-ink/5 hover:text-ink",
  danger: "border border-debt-line bg-surface text-debt hover:bg-debt-bg",
  light: "bg-cream text-ink hover:bg-white",
  "outline-light": "border border-cream/30 text-cream hover:border-cream hover:bg-cream/5",
};

const SIZE: Record<NonNullable<ButtonProps["size"]>, string> = {
  lg: "h-12 px-6 text-base",
  md: "h-10 px-5 text-sm",
  sm: "h-8 px-3 text-sm",
};

export function Button({ variant = "primary", size = "md", loading = false, className, disabled, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "group/btn inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-colors duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Badge({ tone = "neutral", className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASS[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-lg border border-line bg-surface", className)} {...rest}>
      {children}
    </div>
  );
}

const CALLOUT_TONE: Record<"info" | "warn" | "error" | "success", string> = {
  info: "border-info-line bg-info-bg text-ink",
  warn: "border-earned-line bg-earned-bg text-ink",
  error: "border-debt-line bg-debt-bg text-ink",
  success: "border-gift-line bg-gift-bg text-ink",
};

export function Callout({
  tone = "info",
  title,
  icon,
  children,
  className,
  ...rest
}: { tone?: keyof typeof CALLOUT_TONE; title?: string; icon?: ReactNode; className?: string; children?: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    <div className={cn("flex gap-3 rounded-lg border p-4 text-sm", CALLOUT_TONE[tone], className)} {...rest}>
      {icon}
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn("text-ink-2", title && "mt-1")}>{children}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-line", className)} aria-hidden="true" />;
}

/** Segmented control: a set of toggle buttons where exactly one is pressed. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 shrink-0 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-200",
            o.value === value ? "bg-ink text-cream" : "text-muted hover:bg-paper hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The product name, set in the display serif. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("display text-[1.75rem] leading-none tracking-tight", className)}>
      True<em className="text-accent">Cost</em>
    </span>
  );
}

/** Title block shared by the four steps: mono kicker, serif title, one lead paragraph. */
export function StepHeader({ step, label, title, children }: { step: number; label: string; title: string; children?: ReactNode }) {
  return (
    <header className="enter max-w-3xl">
      <p className="kicker flex items-center gap-3 text-muted">
        <span className="num text-ink">{String(step).padStart(2, "0")}</span>
        <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
        <span>
          Step {step} of 4 · {label}
        </span>
      </p>
      <h1 data-step-title tabIndex={-1} className="display mt-4 text-5xl sm:text-6xl lg:text-7xl">
        {title}
      </h1>
      {children && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-2">{children}</p>}
    </header>
  );
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A number that counts up to its value when it first appears. Screen readers get the final value only. */
export function CountUp({ value, format, duration = 1100, delay = 0, className }: { value: number; format: (n: number) => string; duration?: number; delay?: number; className?: string }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const from = useRef(0);
  useEffect(() => {
    const still = reducedMotion();
    const start = still ? value : from.current;
    let raf = 0;
    let t0 = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      const p = still ? 1 : Math.min(1, Math.max(0, (t - t0 - delay) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      const n = Math.round(start + (value - start) * eased);
      setShown(n);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, delay]);
  return (
    <span className={cn("num", className)}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/** Loading placeholder for the whole app: same header and column as the real thing, so nothing jumps. */
export function AppSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-8" aria-busy="true" aria-label="Loading TrueCost">
      <div className="flex h-20 items-center">
        <Wordmark />
      </div>
      <Skeleton className="h-[480px] w-full rounded-[28px]" />
      <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
