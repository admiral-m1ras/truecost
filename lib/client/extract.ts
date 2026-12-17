/**
 * Browser side of POST /api/extract: one request per file (contract: header of app/api/extract/route.ts).
 *   .txt           -> `file`
 *   photo          -> `pages` (one JPEG <= 1600 px)
 *   PDF            -> `pages` (<= 3 JPEG) + `text` (text layer)
 * `name` always carries the original file name.
 */
import type { ExtractResponse } from "@/lib/contracts";
import { UserError } from "./errors";
import { compressImage } from "./image";
import { preparePdf } from "./pdf";

export type FileKind = "pdf" | "image" | "text";
export const MAX_FILES = 4;
const MAX_RAW_BYTES = 25 * 1024 * 1024;
/** Matches the server's MAX_TEXT_CHARS (app/api/extract/route.ts). */
const MAX_TEXT_BYTES = 60_000;
const REQUEST_TIMEOUT_MS = 125_000;
/** Shorter than this, a PDF's text layer is a scan's stray words, not the letter. */
const MIN_PDF_TEXT = 200;

export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain";

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function classifyFile(file: File): { kind: FileKind } | { error: string } {
  const ext = extensionOf(file.name);
  const type = file.type.toLowerCase();
  if (ext === "heic" || ext === "heif" || type === "image/heic" || type === "image/heif") {
    return { error: "HEIC photos aren't supported. Send a JPEG, or take a screenshot of the letter." };
  }
  if (file.size === 0) return { error: "This file is empty." };
  if (file.size > MAX_RAW_BYTES) return { error: "This file is larger than 25 MB. Send a smaller photo or a screenshot." };
  if (type === "application/pdf" || ext === "pdf") return { kind: "pdf" };
  if (["png", "jpg", "jpeg", "webp"].includes(ext) || ["image/png", "image/jpeg", "image/webp"].includes(type)) {
    return { kind: "image" };
  }
  if (ext === "txt" || type === "text/plain") {
    if (file.size > MAX_TEXT_BYTES) return { error: "This text file is too long for one letter." };
    return { kind: "text" };
  }
  return { error: "Unsupported file type. Use a PDF, PNG, JPG, WebP or a .txt file." };
}

async function post(form: FormData, name: string): Promise<ExtractResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch("/api/extract", { method: "POST", body: form, signal: controller.signal });
    try {
      return (await res.json()) as ExtractResponse;
    } catch {
      return { ok: false, fileName: name, message: `The server answered ${res.status} without details. Try again.` };
    }
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    return {
      ok: false,
      fileName: name,
      message: aborted ? "Reading took too long. Try again, or send a smaller file." : "Couldn't reach the server. Check your connection and try again.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Prepares one file in the browser, sends it, and returns the API's answer. */
export async function extractFile(
  file: File,
  kind: FileKind,
  onStage: (stage: "preparing" | "reading") => void,
): Promise<ExtractResponse> {
  const form = new FormData();
  form.append("name", file.name);
  onStage("preparing");
  try {
    if (kind === "text") {
      form.append("file", file, file.name);
    } else if (kind === "image") {
      form.append("pages", await compressImage(file), "page-1.jpg");
    } else {
      const { pages, text } = await preparePdf(file);
      // A PDF with a real text layer is read from its text alone (the path the benchmark measured: $0 error on
      // 20 PDFs). Page images go only for scans, where there is no text to read.
      if (text && text.trim().length >= MIN_PDF_TEXT) form.append("text", text);
      else pages.forEach((page, i) => form.append("pages", page, `page-${i + 1}.jpg`));
    }
  } catch (e) {
    if (e instanceof UserError) return { ok: false, fileName: file.name, message: e.message };
    return { ok: false, fileName: file.name, message: "We couldn't prepare this file. Try a screenshot of the letter." };
  }
  onStage("reading");
  return post(form, file.name);
}
