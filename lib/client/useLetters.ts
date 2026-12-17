/**
 * State of the letters: files in flight, failed files and finished (editable) letters.
 * Finished letters live in sessionStorage so a reload keeps them. Files are never stored.
 * Browser only (the app shell is loaded with ssr: false, so reading storage in an initializer is safe).
 */
import { useEffect, useRef, useState } from "react";
import { entryFromResult } from "./entries";
import { MAX_FILES, classifyFile, extractFile, type FileKind } from "./extract";
import { plural } from "./format";
import { uid } from "./ids";
import { sampleLetters } from "./samples";
import type { Letter, OfferEntry } from "./types";

const PARALLEL_READS = 2;

const STORAGE_KEY = "truecost:letters:v1";

function looksLikeEntry(value: unknown): value is OfferEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<OfferEntry>;
  return typeof e.id === "string" && typeof e.school === "string" && Array.isArray(e.items) && !!e.coa && !!e.stated;
}

function restore(): Letter[] {
  try {
    const raw = typeof window === "undefined" ? null : window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(looksLikeEntry)
      .map((entry) => ({ id: entry.id, fileName: entry.fileName, fileSize: null, status: "done" as const, entry }));
  } catch {
    return [];
  }
}

export function doneEntries(letters: Letter[]): OfferEntry[] {
  return letters.flatMap((l) => (l.status === "done" && l.entry ? [l.entry] : []));
}

export function useLetters() {
  const [letters, setLetters] = useState<Letter[]>(restore);
  const [notice, setNotice] = useState<string | null>(null);
  const files = useRef(new Map<string, { file: File; kind: FileKind }>());
  // At most two letters are read at once: Adaption answers 429 to more parallel requests from one key.
  const busy = useRef(0);
  const waiting = useRef<(() => void)[]>([]);
  async function withSlot<T>(job: () => Promise<T>): Promise<T> {
    if (busy.current >= PARALLEL_READS) await new Promise<void>((go) => waiting.current.push(go));
    busy.current += 1;
    try {
      return await job();
    } finally {
      busy.current -= 1;
      waiting.current.shift()?.();
    }
  }

  useEffect(() => {
    try {
      const entries = doneEntries(letters);
      if (entries.length === 0) window.sessionStorage.removeItem(STORAGE_KEY);
      else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Storage full or blocked: the app still works, it just won't survive a reload.
    }
  }, [letters]);

  const patch = (id: string, change: Partial<Letter>) =>
    setLetters((prev) => prev.map((l) => (l.id === id ? { ...l, ...change } : l)));

  async function run(id: string) {
    const source = files.current.get(id);
    if (!source) return;
    patch(id, { status: "preparing", message: undefined, retryable: undefined });
    try {
      const res = await withSlot(() => extractFile(source.file, source.kind, (stage) => patch(id, { status: stage })));
      if (res.ok) {
        files.current.delete(id);
        patch(id, { status: "done", message: undefined, entry: entryFromResult(id, res.result) });
      } else {
        patch(id, { status: "error", message: res.message, retryable: true });
      }
    } catch {
      patch(id, { status: "error", message: "Something went wrong while reading this file. Try again.", retryable: true });
    }
  }

  function addFiles(incoming: File[]) {
    let slots = MAX_FILES - letters.filter((l) => l.status !== "error").length;
    const rows: Letter[] = [];
    const started: string[] = [];
    let skipped = 0;
    const duplicates: string[] = [];
    const seen = new Set(letters.filter((l) => l.status !== "error").map((l) => `${l.fileName}|${l.fileSize}`));
    for (const file of incoming) {
      const id = uid();
      const verdict = classifyFile(file);
      const key = `${file.name}|${file.size}`;
      if (seen.has(key)) {
        duplicates.push(file.name);
      } else if ("error" in verdict) {
        rows.push({ id, fileName: file.name, fileSize: file.size, status: "error", message: verdict.error });
      } else if (slots <= 0) {
        skipped += 1;
      } else {
        slots -= 1;
        seen.add(key);
        files.current.set(id, { file, kind: verdict.kind });
        rows.push({ id, fileName: file.name, fileSize: file.size, status: "preparing" });
        started.push(id);
      }
    }
    const notes = [
      skipped > 0 ? `You can compare up to ${MAX_FILES} letters. ${plural(skipped, "file")} ${skipped === 1 ? "wasn't" : "weren't"} added.` : "",
      duplicates.length ? `${duplicates.join(", ")} ${duplicates.length === 1 ? "is" : "are"} already added.` : "",
    ].filter(Boolean);
    setNotice(notes.length ? notes.join(" ") : null);
    setLetters((prev) => [...prev, ...rows]);
    for (const id of started) void run(id);
  }

  function retry(id: string) {
    // A failed letter doesn't hold a slot, so the others may have filled all of them meanwhile.
    const active = letters.filter((l) => l.status !== "error" && l.id !== id).length;
    if (active >= MAX_FILES) {
      setNotice(`You can compare up to ${MAX_FILES} letters. Remove one to retry this file.`);
      return;
    }
    void run(id);
  }

  function remove(id: string) {
    files.current.delete(id);
    setLetters((prev) => prev.filter((l) => l.id !== id));
    setNotice(null);
  }

  function clear() {
    files.current.clear();
    setLetters([]);
    setNotice(null);
  }

  /** Replaces everything with the three demo letters. No API call. */
  function loadSamples() {
    files.current.clear();
    setLetters(sampleLetters());
    setNotice(null);
  }

  function updateEntry(id: string, update: (entry: OfferEntry) => OfferEntry) {
    setLetters((prev) => prev.map((l) => (l.id === id && l.entry ? { ...l, entry: update(l.entry) } : l)));
  }

  return { letters, notice, addFiles, retry, remove, clear, loadSamples, updateEntry };
}
