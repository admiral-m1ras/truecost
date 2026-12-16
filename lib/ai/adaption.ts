/**
 * Minimal client for Adaption's OpenAI-compatible Chat Completions endpoint.
 * Docs: https://docs.adaptionlabs.ai/api/python/resources/chat/subresources/completions/methods/create
 * POST {base}/api/v1/chat/completions, Authorization: Bearer pt_live_...
 * Server-only: never import this from a client component (it reads the API key).
 */
import "server-only";

const BASE_URL = process.env.ADAPTION_BASE_URL ?? "https://api.prod.adaptionlabs.ai";
/** S1b gate (docs/adaption-notes.md): gemma-4-31b-it answers in 6-10 s; qwen3.5-397b thinks for ~70 s. */
export const DEFAULT_MODEL = process.env.ADAPTION_MODEL ?? "gemma-4-31b-it";
/** Optional reasoning_effort (none…max). "none" makes qwen models answer without a long think. */
const REASONING_EFFORT = process.env.ADAPTION_REASONING_EFFORT || undefined;

interface Completion {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
}

/** The answer text, or a clear error when a reasoning model spent the whole budget thinking. */
function contentOf(json: Completion): string {
  const choice = json.choices?.[0];
  const content = choice?.message?.content;
  if (content) return content;
  throw new AdaptionError(
    502,
    `empty completion (finish_reason ${choice?.finish_reason ?? "none"}); a thinking model may have used max_tokens on reasoning: set ADAPTION_MODEL=gemma-4-31b-it or ADAPTION_REASONING_EFFORT=none`,
  );
}

/** Mock mode: no key, or MOCK_AI=1. The demo and the tests must work without keys. */
/** Placeholder keys such as "pt_live_xxx" count as no key, so a copied .env.example still runs the demo. */
export function isMock(): boolean {
  const key = process.env.ADAPTION_API_KEY?.trim() ?? "";
  return process.env.MOCK_AI === "1" || key === "" || /^(pt_live_)?x+$/i.test(key) || key.includes("...") || key.includes("…");
}

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "auto" | "low" | "high" } }
  | { type: "file"; file: { file_data: string; filename: string } };

export class AdaptionError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`Adaption API ${status}: ${body.slice(0, 300)}`);
  }
}

interface ChatJsonOptions {
  system: string;
  parts: ContentPart[];
  /** Earlier turns, e.g. a failed answer and the error, for a retry. */
  followUp?: { role: "assistant" | "user"; content: string }[];
  schemaName: string;
  /** JSON Schema object (no $schema key). */
  schema: Record<string, unknown>;
  model?: string;
  maxTokens?: number;
  signal?: AbortSignal;
}

/** The model answered, but not with parseable JSON. Keeps the text for the retry. */
export class AdaptionJsonError extends Error {
  constructor(readonly content: string) {
    super(`model did not return JSON: ${content.slice(0, 120)}`);
  }
}

/**
 * Closes a JSON object cut off at max_tokens. Under strict json_schema gemma sometimes pads with
 * whitespace instead of writing the last key, so everything before the padding is good.
 */
export function closeTruncatedJson(s: string): string | null {
  const closers: string[] = [];
  let inString = false;
  let escaped = false;
  for (const ch of s) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") closers.push("}");
    else if (ch === "[") closers.push("]");
    else if (ch === "}" || ch === "]") closers.pop();
  }
  if (inString || !closers.length) return null;
  return s.trimEnd().replace(/,$/, "") + closers.reverse().join("");
}

/** JSON from a completion that may wrap it in ```json fences or a <think> block, or be cut off. */
export function parseJsonContent(content: string): unknown {
  const s = stripThinking(content).replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  const candidates = [s, start >= 0 && end > start ? s.slice(start, end + 1) : null, start >= 0 ? closeTruncatedJson(s.slice(start)) : null];
  for (const c of candidates) {
    if (!c) continue;
    try {
      return JSON.parse(c);
    } catch {
      /* next candidate */
    }
  }
  throw new AdaptionJsonError(content);
}

/** One chat completion that must return JSON matching `schema`. Returns the parsed JSON (unvalidated). */
export async function chatJson(opts: ChatJsonOptions): Promise<{ data: unknown; model: string }> {
  const model = opts.model ?? DEFAULT_MODEL;
  const res = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.ADAPTION_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: opts.maxTokens ?? 4000,
      ...(REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {}),
      messages: [{ role: "system", content: opts.system }, { role: "user", content: opts.parts }, ...(opts.followUp ?? [])],
      // Strict schema: with json_object gemma-4-31b-it failed 6 of 6 pdf/png letters (S1b).
      response_format: { type: "json_schema", json_schema: { name: opts.schemaName, strict: true, schema: opts.schema } },
    }),
    signal: opts.signal,
  });
  if (!res.ok) throw new AdaptionError(res.status, await res.text());
  const json = (await res.json()) as Completion;
  return { data: parseJsonContent(contentOf(json)), model: json.model ?? model };
}

/** Reasoning models may inline their thinking; it is never part of the answer. */
export const stripThinking = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, "").trim();

/** Plain-text completion (used for the appeal letter). */
export async function chatText(
  system: string,
  user: string,
  opts: { model?: string; temperature?: number; maxTokens?: number; signal?: AbortSignal } = {},
): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.ADAPTION_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? DEFAULT_MODEL,
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 1500,
      ...(REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: opts.signal,
  });
  if (!res.ok) throw new AdaptionError(res.status, await res.text());
  return stripThinking(contentOf((await res.json()) as Completion));
}
