import { NextResponse } from "next/server";
import { createReport } from "@/lib/db";
import { parseReportInput } from "@/lib/validate";
import { clientIp, rateLimit, tooManyRequests, WRITE_RULES } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const limit = await rateLimit(clientIp(req), "report", WRITE_RULES);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = parseReportInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  try {
    const saved = await createReport(params.id, parsed.value);
    if (!saved) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to send report.", detail: String(err) },
      { status: 500 }
    );
  }
}
