/** Browser side of POST /api/negotiate: the server computes every number, the model only writes text. */
import type { NegotiateRequest, NegotiateResponse } from "@/lib/contracts";

const TIMEOUT_MS = 60_000;

export async function requestLetter(req: NegotiateRequest): Promise<{ ok: true; data: NegotiateResponse } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("/api/negotiate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, message: "The letter couldn't be drafted. Try again in a moment." };
    const data = (await res.json()) as Partial<NegotiateResponse>;
    if (typeof data.letter !== "string") return { ok: false, message: "The letter came back empty. Try again." };
    return { ok: true, data: { letter: data.letter, questions: data.questions ?? [], factsUsed: data.factsUsed ?? [], mock: data.mock ?? false } };
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    return { ok: false, message: aborted ? "Drafting took too long. Try again." : "Couldn't reach the server. Check your connection and try again." };
  } finally {
    clearTimeout(timer);
  }
}

export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The async clipboard needs a secure context and focus. Fall back to a selected, off-screen textarea.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}
