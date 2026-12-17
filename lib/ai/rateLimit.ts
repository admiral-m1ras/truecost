/**
 * Rough request counter that protects Adaption credits on the public deploy (S4).
 * In memory, per server instance: good enough against a script hammering one instance,
 * not a real quota. Limits: env EXTRACT_PER_IP (per 10 min) and EXTRACT_PER_DAY (all IPs).
 */
const WINDOW_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Limiter {
  take(ip: string, now?: number): { ok: true } | { ok: false; retryAfterSec: number; message: string };
}

export function createLimiter(perIp: number, perDay: number): Limiter {
  const hits = new Map<string, number[]>();
  let day = { start: 0, count: 0 };
  return {
    take(ip, now = Date.now()) {
      if (now - day.start >= DAY_MS) day = { start: now, count: 0 };
      if (day.count >= perDay) {
        return { ok: false, retryAfterSec: Math.ceil((day.start + DAY_MS - now) / 1000), message: "The demo has used today's AI budget. Try the sample letters, or come back tomorrow." };
      }
      const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
      if (recent.length >= perIp) {
        const retryAfterSec = Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
        hits.set(ip, recent);
        return { ok: false, retryAfterSec, message: `Too many requests from this device. Try again in ${Math.ceil(retryAfterSec / 60)} min.` };
      }
      recent.push(now);
      hits.set(ip, recent);
      if (hits.size > 5000) hits.clear();
      day.count++;
      return { ok: true };
    },
  };
}

/** Client IP behind Vercel's proxy; "local" in dev. */
export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return fwd?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}

const envInt = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const extractLimiter = createLimiter(envInt("EXTRACT_PER_IP", 24), envInt("EXTRACT_PER_DAY", 600));
export const negotiateLimiter = createLimiter(envInt("NEGOTIATE_PER_IP", 12), envInt("NEGOTIATE_PER_DAY", 300));
/** College search types as you go, so the per-IP window is wider; the day cap keeps us under api.data.gov's quota. */
export const scorecardLimiter = createLimiter(envInt("SCORECARD_PER_IP", 120), envInt("SCORECARD_PER_DAY", 20_000));
