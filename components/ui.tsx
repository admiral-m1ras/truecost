/** Shared building blocks. One radius (8px), borders instead of shadows, colour only for meaning. */
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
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
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  loading?: boolean;
};

const VARIANT: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "bg-ink text-white hover:bg-ink-2 disabled:hover:bg-ink",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-paper",
  ghost: "text-muted hover:bg-black/5 hover:text-ink",
  danger: "border border-debt-line bg-surface text-debt hover:bg-debt-bg",
};

export function Button({ variant = "primary", size = "md", loading = false, className, disabled, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "md" ? "h-10 px-4 text-sm" : "h-8 px-3 text-sm",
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
        "inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-xs font-medium whitespace-nowrap",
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
    <div role="group" aria-label={label} className={cn("inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 rounded-lg px-3 text-sm font-medium transition-colors",
            o.value === value ? "bg-ink text-white" : "text-muted hover:bg-paper hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Loading placeholder for the whole app: same header and column as the real thing, so nothing jumps. */
export function AppSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6" aria-busy="true" aria-label="Loading TrueCost">
      <div className="flex h-16 items-center">
        <span className="text-lg font-semibold tracking-tight">TrueCost</span>
      </div>
      <Skeleton className="h-12 w-full" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-6 h-52 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
