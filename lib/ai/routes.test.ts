/** The public API routes refuse bad input before anything reaches the paid model. Mock mode: no credits. */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { analyzeOffer } from "@/lib/engine";
import { DEFAULT_ASSUMPTIONS, type ExtractedOffer } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";

vi.mock("server-only", () => ({}));
beforeAll(() => vi.stubEnv("MOCK_AI", "1"));
afterAll(() => vi.unstubAllEnvs());

const { POST: extract } = await import("@/app/api/extract/route");
const { POST: negotiate } = await import("@/app/api/negotiate/route");
const { MAX_TEXT_CHARS, looksLikeImage, looksLikePdf } = await import("./fileCheck");

const post = (form: FormData) => extract(new Request("http://x/api/extract", { method: "POST", body: form }));
const fileForm = (bytes: BlobPart, name: string, type: string) => {
  const f = new FormData();
  f.append("file", new File([bytes], name, { type }));
  return f;
};

describe("POST /api/extract input checks", () => {
  it("reads a real letter (txt, png, pdf)", async () => {
    for (const [n, t] of [["whitmore.txt", "text/plain"], ["whitmore.png", "image/png"], ["whitmore.pdf", "application/pdf"]]) {
      const res = await post(fileForm(readFileSync(`fixtures/letters/${n}`), n, t));
      expect(res.status, n).toBe(200);
    }
  });
  it("refuses a text field longer than the cap", async () => {
    const f = new FormData();
    f.append("pages", new File([readFileSync("fixtures/letters/whitmore.png")], "p1.png", { type: "image/png" }));
    f.append("text", "x".repeat(MAX_TEXT_CHARS + 1));
    expect((await post(f)).status).toBe(413);
  });
  it("refuses a .txt longer than the cap, and an empty one", async () => {
    expect((await post(fileForm("y".repeat(MAX_TEXT_CHARS + 1), "a.txt", "text/plain"))).status).toBe(413);
    expect((await post(fileForm("   ", "a.txt", "text/plain"))).status).toBe(400);
  });
  it("refuses text dressed up as an image or a PDF", async () => {
    expect((await post(fileForm("not an image", "evil.png", "image/png"))).status).toBe(415);
    expect((await post(fileForm("not a pdf", "evil.pdf", "application/pdf"))).status).toBe(415);
  });
  it("knows the real signatures", () => {
    const buf = (...b: number[]) => new Uint8Array([...b, ...new Array(12).fill(0)]).buffer;
    expect(looksLikeImage("image/png", buf(0x89, 0x50, 0x4e, 0x47))).toBe(true);
    expect(looksLikeImage("image/jpeg", buf(0xff, 0xd8, 0xff))).toBe(true);
    expect(looksLikeImage("image/webp", new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ").buffer)).toBe(true);
    expect(looksLikeImage("image/gif", buf(0x47, 0x49, 0x46))).toBe(false);
    expect(looksLikePdf(new TextEncoder().encode("%PDF-1.7").buffer)).toBe(true);
  });
});

describe("POST /api/negotiate validation", () => {
  const W = analyzeOffer(whitmore as ExtractedOffer, DEFAULT_ASSUMPTIONS, "w");
  const V = analyzeOffer(lakeview as ExtractedOffer, DEFAULT_ASSUMPTIONS, "v");
  const call = (body: unknown) =>
    negotiate(new Request("http://x/api/negotiate", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

  it("answers a real request with the ask in the letter", async () => {
    const res = await call({ target: W, competitors: [V], student: {} });
    expect(res.status).toBe(200);
    expect((await res.json()).letter).toContain("$38,761");
  });
  it("answers 400, not 500, to broken offers", async () => {
    for (const body of [
      { target: { school: "A" }, competitors: [] },
      { target: W, competitors: [null] },
      { target: W, competitors: "no" },
      { target: { ...W, netPriceGao: "1e9" }, competitors: [] },
      { target: W, competitors: new Array(11).fill(V) },
      null,
    ]) expect((await call(body)).status).toBe(400);
  });
  it("trims what the student wrote in the template letter too", async () => {
    const res = await call({ target: W, competitors: [V], student: { circumstance: "z".repeat(3_000_000) } });
    const { letter } = await res.json();
    expect(letter.length).toBeLessThan(5000);
  });
});
