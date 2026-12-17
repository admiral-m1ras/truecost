"use client";

/** Form controls with one look: 40px tall, 8px radius, visible labels. */
import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "./ui";

const CONTROL =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted/70 " +
  "disabled:bg-paper disabled:text-muted aria-[invalid=true]:border-debt aria-[invalid=true]:bg-debt-bg/40";

export function Field({
  label,
  hint,
  error,
  labelClassName,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | false;
  /** Extra classes for the label, e.g. "lg:sr-only" where a column header already shows it. */
  labelClassName?: string;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className={cn("mb-1 block text-xs font-medium text-ink-2", labelClassName)}>
        {label}
      </label>
      {children({ id, describedBy: note ? noteId : undefined })}
      {note && (
        <p id={noteId} className={cn("mt-1 text-xs", error ? "text-debt" : "text-muted")}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" className={cn(CONTROL, className)} {...rest} />;
}

export function SelectInput({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, "pr-8", className)} {...rest}>
      {children}
    </select>
  );
}

/**
 * Dollar amount. Keeps what the user is typing until the field loses focus, so "1." or "$21,0" never
 * gets rewritten under the cursor. `value` is null for "not in the letter" when `nullable`.
 */
export function MoneyInput({
  value,
  onChange,
  nullable = false,
  className,
  ...rest
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  nullable?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  const parsed = shown.trim() === "" ? null : Number(shown.replace(/[$,\s]/g, ""));
  const invalid = parsed !== null && (!Number.isFinite(parsed) || parsed < 0);
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        if (text.trim() === "") return onChange(nullable ? null : 0);
        const n = Number(text.replace(/[$,\s]/g, ""));
        if (Number.isFinite(n) && n >= 0) onChange(n);
      }}
      onBlur={() => setDraft(null)}
      className={cn(CONTROL, "num text-right", className)}
      {...rest}
    />
  );
}
