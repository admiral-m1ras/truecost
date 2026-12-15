import type { NegotiateRequest } from "@/lib/contracts";
import { negotiate } from "@/lib/ai/negotiate";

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
  return Response.json(await negotiate({ ...body, student: body.student ?? {} }));
}
