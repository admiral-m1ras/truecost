/**
 * Photo -> JPEG of at most 1600 px on the long side (Vercel caps a request body at ~4.5 MB).
 * Browser only: uses createImageBitmap and canvas.
 */
import { UserError } from "./errors";

export const MAX_SIDE = 1600;

export function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob returned null"))), "image/jpeg", quality);
  });
}

/** Re-encodes at lower quality until the result fits `maxBytes`. Returns the last attempt if none fits. */
export async function encodeToFit(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  let blob = await canvasToJpeg(canvas, 0.88);
  for (const quality of [0.78, 0.66, 0.55]) {
    if (blob.size <= maxBytes) break;
    blob = await canvasToJpeg(canvas, quality);
  }
  return blob;
}

export async function compressImage(file: Blob, maxBytes = 3.5 * 1024 * 1024): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new UserError("We couldn't open this image. If it's a HEIC photo, send a JPEG or a screenshot of the letter.");
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new UserError("This browser can't process images. Try another browser.");
    // JPEG has no alpha: paint white first so transparent PNG screenshots don't turn black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await encodeToFit(canvas, maxBytes);
  } finally {
    bitmap.close();
  }
}
