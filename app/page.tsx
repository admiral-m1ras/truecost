"use client";

/**
 * Walking skeleton (S0): upload -> /api/extract (one request per file) -> list, and a
 * comparison of the three demo letters from DEMO_ANALYSES (no API, instant).
 * Stream A replaces this page with the real flow (S6).
 */
import { useState } from "react";
import type { ExtractResponse, ExtractResult } from "@/lib/contracts";
import { DEMO_ANALYSES } from "@/lib/engine/demoAnalysis";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

async function extractOne(file: File): Promise<ExtractResponse> {
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await fetch("/api/extract", { method: "POST", body: form });
    return (await res.json()) as ExtractResponse;
  } catch {
    return { ok: false, fileName: file.name, message: "Network error." };
  }
}

export default function Home() {
  const [results, setResults] = useState<ExtractResult[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const responses = await Promise.all(Array.from(files).map(extractOne));
    setResults(responses.flatMap((r) => (r.ok ? [r.result] : [])));
    setErrors(responses.flatMap((r) => (r.ok ? [] : [`${r.fileName}: ${r.message}`])));
    setBusy(false);
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">TrueCost</h1>
      <p className="mt-2 text-zinc-600">See what college really costs before you sign.</p>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <label className="cursor-pointer rounded-lg border border-dashed border-zinc-300 px-6 py-4 text-sm text-zinc-600">
          {busy ? "Reading letters..." : "Choose aid letters (PDF, photo, screenshot, .txt)"}
          <input
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
            className="sr-only"
            onChange={(e) => upload(e.target.files)}
          />
        </label>
        <button type="button" className="text-sm underline" onClick={() => setShowDemo(true)}>
          Try with sample letters
        </button>
      </div>

      {errors.length > 0 && (
        <ul className="mt-4 text-sm text-red-700">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {results.length > 0 && (
        <ul className="mt-6 space-y-2 text-sm" data-testid="extracted">
          {results.map((r) => (
            <li key={r.fileName}>
              <strong>{r.offer.school}</strong>: {r.offer.aidItems.length} aid lines, letter says you pay{" "}
              {r.offer.stated.netCost === null ? "n/a" : usd(r.offer.stated.netCost)} ({r.mock ? "demo data" : r.model}, {r.ms} ms)
            </li>
          ))}
        </ul>
      )}

      {showDemo && (
        <table className="mt-10 w-full text-left text-sm" data-testid="demo-compare">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-2">College</th>
              <th>Letter says / yr</th>
              <th>Real net price / yr</th>
              <th>4 years</th>
              <th>Borrowed (student + parent)</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_ANALYSES.map((a) => (
              <tr key={a.id} className="border-t border-zinc-200">
                <td className="py-2">{a.school}</td>
                <td>{a.statedNetCost === null ? "n/a" : usd(a.statedNetCost)}</td>
                <td>{usd(a.netPriceGao)}</td>
                <td>{usd(a.fourYear.totalNetPrice)}</td>
                <td>{usd(a.fourYear.studentDebt + a.fourYear.parentDebt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
