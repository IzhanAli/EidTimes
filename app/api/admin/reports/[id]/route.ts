import { NextResponse } from "next/server";
import { currentAdmin } from "@/lib/auth";
import { deleteReport } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dismiss a report once it has been dealt with. */
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await currentAdmin())) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const removed = await deleteReport(params.id);
    if (!removed) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to dismiss report.", detail: String(err) },
      { status: 500 }
    );
  }
}
