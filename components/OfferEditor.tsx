"use client";

import { useId, useState } from "react";
import { AID_TYPES, type AidType, type ClassifiedItem, type OfferAnalysis } from "@/lib/contracts";
import { AID_TYPE_LABEL, CATEGORY_META, COA_LABEL, type CoaKey } from "@/lib/client/category";
import { blankItem, validateEntry } from "@/lib/client/entries";
import { usd } from "@/lib/client/format";
import type { OfferEntry, ReviewItem } from "@/lib/client/types";
import { fictionalNameOf } from "@/lib/client/scorecard";
import { useColleges } from "@/lib/client/useColleges";
import { Field, MoneyInput, SelectInput, TextInput } from "./fields";
import { AlertIcon, InfoIcon, PlusIcon, TrashIcon } from "./icons";
import { Badge, Button, Callout, Card, cn } from "./ui";

const ROW_COLUMNS =
  "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,2.4fr)_minmax(0,1.4fr)_minmax(0,2.4fr)]";
const COA_KEYS: CoaKey[] = ["tuitionFees", "housingFood", "books", "transportation", "personal", "other"];

interface Props {
  entry: OfferEntry;
  index: number;
  /** The engine's reading of this letter, used to show how each line is counted. */
  analysis: OfferAnalysis | null;
  onChange: (update: (entry: OfferEntry) => OfferEntry) => void;
  onRemove: () => void;
}

/** Engine items follow the order of the named lines; match them back to the rows by position and label. */
function classifiedByKey(entry: OfferEntry, analysis: OfferAnalysis | null): Map<string, ClassifiedItem> {
  const map = new Map<string, ClassifiedItem>();
  if (!analysis) return map;
  const named = entry.items.filter((i) => i.label.trim() !== "");
  named.forEach((row, j) => {
    const found = analysis.items[j];
    if (found && found.label === row.label.trim()) map.set(row.key, found);
  });
  return map;
}

function LineRow({
  item,
  entry,
  classified,
  unnamed,
  onPatch,
  onRemove,
}: {
  item: ReviewItem;
  entry: OfferEntry;
  classified: ClassifiedItem | undefined;
  unnamed: boolean;
  onPatch: (patch: Partial<ReviewItem>) => void;
  onRemove: () => void;
}) {
  const needsReview = classified?.needsReview ?? false;
  const category = classified ? CATEGORY_META[classified.category] : null;
  return (
    <li
      className={cn(
        "rounded-lg border p-3",
        unnamed
          ? "border-debt bg-debt-bg/40"
          : item.unverified
            ? "border-debt-line bg-debt-bg/30"
            : needsReview
              ? "border-earned-line bg-earned-bg/40"
              : "border-line bg-surface",
      )}
    >
      <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-6", ROW_COLUMNS)}>
        <Field label="Line name" className="col-span-2 sm:col-span-3 xl:col-span-1" labelClassName="xl:sr-only" error={unnamed && "Name this line"}>
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              aria-invalid={unnamed || undefined}
              value={item.label}
              onChange={(e) => onPatch({ label: e.target.value })}
            />
          )}
        </Field>
        <Field label="Amount ($)" className="sm:col-span-2 xl:col-span-1" labelClassName="xl:sr-only">
          {({ id }) => <MoneyInput id={id} value={item.amount} onChange={(v) => onPatch({ amount: v ?? 0 })} />}
        </Field>
        <Field label="Per" className="sm:col-span-1" labelClassName="xl:sr-only">
          {({ id }) => (
            <SelectInput id={id} value={item.period} onChange={(e) => onPatch({ period: e.target.value === "term" ? "term" : "year" })}>
              <option value="year">Year</option>
              <option value="term">Term</option>
            </SelectInput>
          )}
        </Field>
        <Field label="Type" className="col-span-2 sm:col-span-2 xl:col-span-1" labelClassName="xl:sr-only">
          {({ id }) => (
            <SelectInput id={id} value={item.typeGuess} onChange={(e) => onPatch({ typeGuess: e.target.value as AidType })}>
              {AID_TYPES.map((t) => (
                <option key={t} value={t}>
                  {AID_TYPE_LABEL[t]}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label="Renewal" className="col-span-2 sm:col-span-2 xl:col-span-1" labelClassName="xl:sr-only">
          {({ id }) => (
            <SelectInput
              id={id}
              value={item.renewable}
              onChange={(e) => onPatch({ renewable: e.target.value as ReviewItem["renewable"] })}
            >
              <option value="unknown">Not stated</option>
              <option value="yes">Renews each year</option>
              <option value="no">First year only</option>
            </SelectInput>
          )}
        </Field>
        <Field label="Condition" className="col-span-2 sm:col-span-2 xl:col-span-1" labelClassName="xl:sr-only">
          {({ id }) => (
            <TextInput
              id={id}
              placeholder="e.g. 3.0 GPA"
              value={item.condition ?? ""}
              onChange={(e) => onPatch({ condition: e.target.value === "" ? null : e.target.value })}
            />
          )}
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {category && classified && (
          <Badge tone={category.tone} title={category.explain}>
            Counted as {category.label.toLowerCase()}
          </Badge>
        )}
        {needsReview && (
          <Badge tone="earned" title="Our rules weren't sure what this line is, or disagreed with the reading. Check the type.">
            <AlertIcon className="size-3.5" /> Check the type
          </Badge>
        )}
        {item.unverified && (
          <Badge tone="debt" title="This line's quote doesn't appear in the letter's text, so the reading may be wrong.">
            <AlertIcon className="size-3.5" /> Not found in the letter text
          </Badge>
        )}
        {item.added && <Badge tone="neutral">Added by you</Badge>}
        {item.period === "term" && item.amount > 0 && (
          <span className="num text-xs text-muted">
            {usd(item.amount)} × {entry.termsPerYear} terms = {usd(item.amount * entry.termsPerYear)} a year
          </span>
        )}
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onRemove}>
          <TrashIcon /> Remove line
        </Button>
      </div>
      {item.evidence && (
        <p className="mt-2 font-mono text-xs break-words text-muted">
          <span className="font-sans font-medium text-ink-2">From the letter: </span>“{item.evidence}”
        </p>
      )}
    </li>
  );
}

export function OfferEditor({ entry, index, analysis, onChange, onRemove }: Props) {
  const listId = useId();
  const [typing, setTyping] = useState(false);
  const suggestions = useColleges(entry.school, typing);
  const issues = validateEntry(entry);
  const classified = classifiedByKey(entry, analysis);
  const setEntry = (patch: Partial<OfferEntry>) => onChange((e) => ({ ...e, ...patch }));
  const setItem = (key: string, patch: Partial<ReviewItem>) =>
    onChange((e) => ({ ...e, items: e.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  const setCoa = (key: CoaKey | "total", value: number | null) => onChange((e) => ({ ...e, coa: { ...e.coa, [key]: value } }));
  const matched = entry.unitid === null ? undefined : suggestions.find((s) => s.unitid === entry.unitid);
  const toCheck = entry.items.filter((i) => i.unverified || classified.get(i.key)?.needsReview).length;

  return (
    <Card className="p-4 sm:p-6" aria-label={`Letter ${index + 1}: ${entry.school || entry.fileName}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">Letter {index + 1}</p>
          <p className="truncate text-sm text-ink-2" title={entry.fileName}>
            {entry.fileName}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          <TrashIcon /> Remove letter
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        {entry.origin === "upload" && entry.mock && (
          <Callout tone="warn" icon={<InfoIcon className="mt-0.5" />} title="Demo mode">
            This server has no AI key, so these lines are a saved sample matched by file name, not what is in your file.
          </Callout>
        )}
        {entry.origin === "upload" && !entry.hasTextLayer && (
          <Callout tone="info" icon={<InfoIcon className="mt-0.5" />} title="Read from an image">
            There is no text to check the quotes against, so compare every amount below with your letter.
          </Callout>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-6">
        <Field
          label="Confirm the college"
          className="sm:col-span-3"
          error={issues.schoolMissing && "Enter the college's name"}
          hint={matched ? `Matched: ${matched.name}${matched.city ? `, ${matched.city}` : ""}${matched.state ? `, ${matched.state}` : ""}` : undefined}
        >
          {({ id, describedBy }) => (
            <>
              <TextInput
                id={id}
                list={listId}
                autoComplete="off"
                aria-describedby={describedBy}
                aria-invalid={issues.schoolMissing || undefined}
                value={entry.school}
                onChange={(e) => {
                  const name = e.target.value;
                  setTyping(true);
                  const hit = suggestions.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
                  // A demo stand-in keeps the fictional name the letter shows. Only its Scorecard id is taken over.
                  setEntry({ school: (hit && fictionalNameOf(hit.name)) || name, unitid: hit?.unitid ?? null });
                }}
              />
              <datalist id={listId}>
                {suggestions.map((s) => (
                  <option key={s.unitid} value={s.name} label={[s.city, s.state].filter(Boolean).join(", ")} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Academic year" className="sm:col-span-2">
          {({ id }) => (
            <TextInput
              id={id}
              placeholder="2027-2028"
              value={entry.academicYear ?? ""}
              onChange={(e) => setEntry({ academicYear: e.target.value === "" ? null : e.target.value })}
            />
          )}
        </Field>
        <Field label="Terms per year" className="sm:col-span-1">
          {({ id }) => (
            <SelectInput id={id} value={entry.termsPerYear} onChange={(e) => setEntry({ termsPerYear: Number(e.target.value) })}>
              <option value={2}>2 (semesters)</option>
              <option value={3}>3 (quarters)</option>
            </SelectInput>
          )}
        </Field>
      </div>

      <section className="mt-8 border-t border-line pt-6" aria-labelledby={`${listId}-says`}>
        <h3 id={`${listId}-says`} className="text-base font-semibold">
          What the letter claims
        </h3>
        <p className="mt-1 text-sm text-muted">The totals printed on the letter. We compare them with the real numbers.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-6">
          <Field label="“Total aid” on the letter ($)" className="sm:col-span-2">
            {({ id }) => (
              <MoneyInput id={id} nullable placeholder="Not printed" value={entry.stated.totalAid} onChange={(v) => setEntry({ stated: { ...entry.stated, totalAid: v } })} />
            )}
          </Field>
          <Field label="“You pay” on the letter ($)" className="sm:col-span-2">
            {({ id }) => (
              <MoneyInput id={id} nullable placeholder="Not printed" value={entry.stated.netCost} onChange={(v) => setEntry({ stated: { ...entry.stated, netCost: v } })} />
            )}
          </Field>
          <Field label="What the letter calls it" className="sm:col-span-2">
            {({ id }) => (
              <TextInput
                id={id}
                placeholder="e.g. Estimated cost after aid"
                value={entry.stated.netCostLabel ?? ""}
                onChange={(e) => setEntry({ stated: { ...entry.stated, netCostLabel: e.target.value === "" ? null : e.target.value } })}
              />
            )}
          </Field>
        </div>
      </section>

      <section className="mt-8 border-t border-line pt-6" aria-labelledby={`${listId}-coa`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id={`${listId}-coa`} className="text-base font-semibold">
              Cost of attendance
            </h3>
            <p className="mt-1 text-sm text-muted">Leave a field empty if the letter doesn&apos;t list it. We&apos;ll add a typical amount and say so.</p>
          </div>
          <Field label="Amounts are per" className="w-32">
            {({ id }) => (
              <SelectInput id={id} value={entry.coa.period} onChange={(e) => setEntry({ coa: { ...entry.coa, period: e.target.value === "term" ? "term" : "year" } })}>
                <option value="year">Year</option>
                <option value="term">Term</option>
              </SelectInput>
            )}
          </Field>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {COA_KEYS.map((key) => (
            <Field key={key} label={`${COA_LABEL[key]} ($)`}>
              {({ id }) => <MoneyInput id={id} nullable placeholder="Not listed" value={entry.coa[key]} onChange={(v) => setCoa(key, v)} />}
            </Field>
          ))}
          <Field label="Total printed ($)" className="col-span-2 sm:col-span-2">
            {({ id }) => <MoneyInput id={id} nullable placeholder="Not printed" value={entry.coa.total} onChange={(v) => setCoa("total", v)} />}
          </Field>
        </div>
      </section>

      <section className="mt-8 border-t border-line pt-6" aria-labelledby={`${listId}-lines`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id={`${listId}-lines`} className="text-base font-semibold">
              Aid lines <span className="font-normal text-muted">· {entry.items.length}</span>
            </h3>
            <p className="mt-1 text-sm text-muted">
              Every line the letter lists, loans and work-study included. We sort them into gifts, earnings and loans by name.
            </p>
          </div>
          {toCheck > 0 && (
            <Badge tone="earned">
              <AlertIcon className="size-3.5" /> {toCheck} to check
            </Badge>
          )}
        </div>

        <div
          aria-hidden="true"
          className={cn("mt-4 hidden gap-3 px-3 pb-2 text-xs font-medium text-ink-2 xl:grid", ROW_COLUMNS)}
        >
          <span>Line name</span>
          <span className="text-right">Amount ($)</span>
          <span>Per</span>
          <span>Type</span>
          <span>Renewal</span>
          <span>Condition</span>
        </div>
        <ul className="mt-4 space-y-3 xl:mt-0">
          {entry.items.map((item) => (
            <LineRow
              key={item.key}
              item={item}
              entry={entry}
              classified={classified.get(item.key)}
              unnamed={issues.unnamedRows.has(item.key)}
              onPatch={(patch) => setItem(item.key, patch)}
              onRemove={() => onChange((e) => ({ ...e, items: e.items.filter((i) => i.key !== item.key) }))}
            />
          ))}
        </ul>
        {entry.items.length === 0 && (
          <p className="mt-4 rounded-lg border border-dashed border-line-strong p-4 text-sm text-muted">
            No lines yet. Add every grant, scholarship, loan and work-study line from the letter.
          </p>
        )}
        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => {
            const row = blankItem();
            onChange((e) => ({ ...e, items: [...e.items, row] }));
          }}
        >
          <PlusIcon /> Add a line
        </Button>
      </section>
    </Card>
  );
}
