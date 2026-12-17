/** Cheap checks on uploads before they reach the paid model (used by app/api/extract). */
/** About 15 pages of letter text; the browser caps a PDF's text layer at the same size. Every character is paid for. */
export const MAX_TEXT_CHARS = 60_000;

/** Checks the file's first bytes, not just the type the client claims, before paying to send it to the model. */
export function looksLikeImage(type: string, bytes: ArrayBuffer): boolean {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (type === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/webp") return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return false;
}
export const looksLikePdf = (bytes: ArrayBuffer) => String.fromCharCode(...new Uint8Array(bytes.slice(0, 5))) === "%PDF-";
