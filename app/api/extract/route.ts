/**
 * POST /api/extract — ONE letter per request (Vercel caps a request body at ~4.5 MB).
 * multipart/form-data, either:
 *   file   one .txt / .png / .jpg / .webp / .pdf (curl, fallback), or
 *   pages  up to 3 images the browser rendered from a PDF (JPEG, <= 1600 px),
 *   text   optional text layer of that PDF (lets us verify evidence),
 *   name   original file name (with pages).
 * Answers ExtractResponse. Do not export `runtime`: cacheComponents is on and Node is the default.
 */
import type { ExtractResponse } from "@/lib/contracts";
import { extractOffer, UserFacingError, type ExtractInput } from "@/lib/ai/extract";
import { AdaptionError, isMock } from "@/lib/ai/adaption";
import { clientIp, extractLimiter } from "@/lib/ai/rateLimit";
import { looksLikeImage, looksLikePdf, MAX_TEXT_CHARS } from "@/lib/ai/fileCheck";

const MAX_TOTAL = 4 * 1024 * 1024;
const MAX_PAGES = 3;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export const maxDuration = 120;

const fail = (fileName: string, message: string, status: number) =>
  Response.json({ ok: false, fileName, message } satisfies ExtractResponse, { status });

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("", "Send multipart/form-data with a 'file' or 'pages' field.", 400);
  }
  const file = form.get("file");
  const pages = form.getAll("pages").filter((p): p is File => p instanceof File);
  const textField = form.get("text");
  const name = String(form.get("name") ?? (file instanceof File ? file.name : "letter"));

  const textValue = typeof textField === "string" ? textField : "";
  const size = (file instanceof File ? file.size : 0) + pages.reduce((s, p) => s + p.size, 0) + textValue.length;
  if (size === 0) return fail(name, "No file.", 400);
  if (size > MAX_TOTAL) return fail(name, "File is larger than 4 MB. Send a smaller photo or a screenshot.", 413);
  if (pages.length > MAX_PAGES) return fail(name, `Up to ${MAX_PAGES} pages per letter.`, 400);
  if (textValue.length > MAX_TEXT_CHARS) return fail(name, "This letter's text is too long. Send up to 15 pages.", 413);

  const input: ExtractInput = { name, text: textValue.trim() ? textValue : null, images: [], pdf: null };
  for (const p of pages) {
    if (!IMAGE_TYPES.includes(p.type)) return fail(name, `Unsupported page type ${p.type}.`, 415);
    const bytes = await p.arrayBuffer();
    if (!looksLikeImage(p.type, bytes)) return fail(name, "A page is not a real image.", 415);
    input.images.push({ type: p.type, bytes });
  }
  if (file instanceof File) {
    const bytes = await file.arrayBuffer();
    if (file.type === "text/plain" || file.name.endsWith(".txt")) {
      const text = Buffer.from(bytes).toString("utf8");
      if (text.length > MAX_TEXT_CHARS) return fail(name, "This text file is too long for one letter.", 413);
      if (!text.trim()) return fail(name, "This text file is empty.", 400);
      input.text = text;
    } else if (file.type === "application/pdf") {
      if (!looksLikePdf(bytes)) return fail(name, "This file is not a real PDF.", 415);
      input.pdf = bytes;
    } else if (IMAGE_TYPES.includes(file.type)) {
      if (!looksLikeImage(file.type, bytes)) return fail(name, "This file is not a real image.", 415);
      input.images.push({ type: file.type, bytes });
    }
    else return fail(name, `Unsupported type ${file.type || "unknown"}. Send a PDF, a JPEG/PNG photo or a screenshot.`, 415);
  }

  // Mock answers cost nothing; real calls spend Adaption credits.
  if (!isMock()) {
    const gate = extractLimiter.take(clientIp(request));
    if (!gate.ok) {
      return Response.json({ ok: false, fileName: name, message: gate.message } satisfies ExtractResponse, {
        status: 429,
        headers: { "Retry-After": String(gate.retryAfterSec) },
      });
    }
  }

  try {
    return Response.json({ ok: true, result: await extractOffer(input) } satisfies ExtractResponse);
  } catch (e) {
    if (e instanceof UserFacingError) return fail(name, e.message, 422);
    // Adaption allows a few requests at a time per key; tell the family to wait instead of "could not read".
    if (e instanceof AdaptionError && e.status === 429) return fail(name, "The AI is busy right now. Wait a minute, then press Retry.", 429);
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    console.error("extract failed:", e);
    return fail(name, timeout ? "The AI took too long on this letter. Try again, or add its lines by hand in Review." : "Could not read this letter. Try again, or add its lines by hand in Review.", 502);
  }
}
