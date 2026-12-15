import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { chatJson, AdaptionJsonError } from "@/lib/ai/adaption";
import { extractOffer, UserFacingError } from "@/lib/ai/extract";
import { createLimiter } from "@/lib/ai/rateLimit";
import whitmore from "@/fixtures/offers/whitmore.json";

vi.mock("@/lib/ai/adaption", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai/adaption")>()),
  isMock: () => false,
  chatJson: vi.fn(),
}));
const model = vi.mocked(chatJson);
const letter = readFileSync("fixtures/letters/whitmore.txt", "utf8");
const txt = { name: "whitmore.txt", text: letter, images: [], pdf: null };

beforeEach(() => model.mockReset());

describe("extractOffer", () => {
  it("returns a valid answer from the first call", async () => {
    model.mockResolvedValue({ data: whitmore, model: "m" });
    const r = await extractOffer(txt);
    expect(r.offer.stated.netCost).toBe(15500);
    expect(r.unverifiedItems).toEqual([]);
    expect(model).toHaveBeenCalledTimes(1);
  });

  it("retries once with the zod error, and uses the fixed answer", async () => {
    const broken = { ...whitmore, termsPerYear: undefined, aidItems: [{ ...whitmore.aidItems[0], period: "semester" }] };
    model.mockResolvedValueOnce({ data: broken, model: "m" }).mockResolvedValueOnce({ data: whitmore, model: "m" });
    const r = await extractOffer(txt);
    expect(r.offer.aidItems).toHaveLength(6);
    const retry = model.mock.calls[1][0].followUp!;
    expect(retry[0]).toMatchObject({ role: "assistant" });
    expect(retry[1].content).toContain("aidItems.0.period");
  });

  it("retries when the answer is not JSON", async () => {
    model.mockRejectedValueOnce(new AdaptionJsonError("Sure! Here is the data")).mockResolvedValueOnce({ data: whitmore, model: "m" });
    expect((await extractOffer(txt)).offer.school).toBe("Whitmore University");
    expect(model.mock.calls[1][0].followUp![1].content).toContain("not valid JSON");
  });

  it("gives up after the retry with a message for the user", async () => {
    model.mockResolvedValue({ data: { school: "X" }, model: "m" });
    await expect(extractOffer(txt)).rejects.toBeInstanceOf(UserFacingError);
    expect(model).toHaveBeenCalledTimes(2);
  });

  it("reads a raw PDF's text layer on the server and verifies evidence against it", async () => {
    model.mockResolvedValue({ data: whitmore, model: "m" });
    const pdf = readFileSync("fixtures/letters/whitmore.pdf");
    const r = await extractOffer({ name: "whitmore.pdf", text: null, images: [], pdf: pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) });
    const sent = model.mock.calls[0][0].parts;
    expect(sent.some((p) => p.type === "text" && p.text.includes("Federal Parent PLUS Loan"))).toBe(true);
    expect(sent.some((p) => p.type === "file")).toBe(false);
    expect(r.unverifiedItems).toEqual([]);
  });

  it("sends a photo as an image and cannot verify evidence", async () => {
    model.mockResolvedValue({ data: whitmore, model: "m" });
    const png = readFileSync("fixtures/letters/whitmore.png");
    const r = await extractOffer({ name: "whitmore.png", text: null, images: [{ type: "image/png", bytes: png.buffer }], pdf: null });
    expect(model.mock.calls[0][0].parts.some((p) => p.type === "image_url")).toBe(true);
    expect(r.unverifiedItems).toBeNull();
  });
});

describe("rate limit", () => {
  it("allows N requests per IP in 10 minutes, then says when to retry", () => {
    const lim = createLimiter(2, 100);
    expect(lim.take("a", 0).ok).toBe(true);
    expect(lim.take("a", 1000).ok).toBe(true);
    const third = lim.take("a", 2000);
    expect(third.ok).toBe(false);
    expect(lim.take("b", 2000).ok).toBe(true);
    expect(lim.take("a", 10 * 60 * 1000 + 1).ok).toBe(true);
  });
  it("has a daily cap across all IPs", () => {
    const lim = createLimiter(10, 2);
    lim.take("a", 0);
    lim.take("b", 0);
    expect(lim.take("c", 0).ok).toBe(false);
    expect(lim.take("c", 24 * 60 * 60 * 1000).ok).toBe(true);
  });
});
