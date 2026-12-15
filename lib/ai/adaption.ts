/**
 * Minimal client for Adaption's OpenAI-compatible Chat Completions endpoint.
 * Docs: https://docs.adaptionlabs.ai/api/python/resources/chat/subresources/completions/methods/create
 * POST {base}/api/v1/chat/completions, Authorization: Bearer pt_live_...
 * Server-only: never import this from a client component (it reads the API key).
 */
import "server-only";

const BASE_URL = process.env.ADAPTION_BASE_URL ?? "https://api.prod.adaptionlabs.ai";
export const DEFAULT_MODEL = process.env.ADAPTION_MODEL ?? "qwen3.5-397b";

/** Mock mode: no key, or MOCK_AI=1. The demo and the tests must work without keys. */
export function isMock(): boolean {
  return process.env.MOCK_AI === "1" || !process.env.ADAPTION_API_KEY;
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

/** JSON from a completion that may wrap it in ```json fences or a <think> block. */
export function parseJsonContent(content: string): unknown {
  const s = stripThinking(content).replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf("{");
    const end = s.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new AdaptionJsonError(content);
  }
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
      messages: [{ role: "system", content: opts.system }, { role: "user", content: opts.parts }, ...(opts.followUp ?? [])],
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
      },
    }),
    signal: opts.signal,
  });
  if (!res.ok) throw new AdaptionError(res.status, await res.text());
  const json = (await res.json()) as { model?: string; choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new AdaptionError(502, "empty completion");
  return { data: parseJsonContent(content), model: json.model ?? model };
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
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: opts.signal,
  });
  if (!res.ok) throw new AdaptionError(res.status, await res.text());
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return stripThinking(json.choices?.[0]?.message?.content ?? "");
}
