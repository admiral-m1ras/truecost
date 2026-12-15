import type { NegotiateRequest } from "@/lib/contracts";
import { negotiate, templateLetter } from "@/lib/ai/negotiate";
import { isMock } from "@/lib/ai/adaption";
import { clientIp, negotiateLimiter } from "@/lib/ai/rateLimit";

export const maxDuration = 90;

export async function POST(request: Request) {
  let body: NegotiateRequest;
  try {
    body = (await request.json()) as NegotiateRequest;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  if (!body?.target?.school || !Array.isArray(body.competitors)) {
    return Response.json({ error: "Need target and competitors." }, { status: 400 });
  }
  const req = { ...body, student: body.student ?? {} };
  // Over the limit the template still answers: it costs nothing.
  if (!isMock() && !negotiateLimiter.take(clientIp(request)).ok) return Response.json(templateLetter(req));
  return Response.json(await negotiate(req));
}
