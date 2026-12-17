import { negotiate, parseNegotiateRequest, templateLetter } from "@/lib/ai/negotiate";
import { isMock } from "@/lib/ai/adaption";
import { clientIp, negotiateLimiter } from "@/lib/ai/rateLimit";

export const maxDuration = 90;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const req = parseNegotiateRequest(body);
  if (!req) return Response.json({ error: "Need a target offer and up to 10 competing offers." }, { status: 400 });
  // Over the limit the template still answers: it costs nothing.
  if (!isMock() && !negotiateLimiter.take(clientIp(request)).ok) return Response.json(templateLetter(req));
  return Response.json(await negotiate(req));
}
