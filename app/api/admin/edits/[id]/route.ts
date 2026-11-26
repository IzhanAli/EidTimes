import { NextResponse } from "next/server";
import { currentAdmin } from "@/lib/auth";
import { approveEditRequest, rejectEditRequest } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Approve (apply to the listing) or reject (discard) a queued edit. */
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await currentAdmin())) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  let action: unknown;
  try {
    ({ action } = await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "Action must be approve or reject." }, { status: 400 });
  }
  try {
    const done =
      action === "approve"
        ? await approveEditRequest(params.id)
        : await rejectEditRequest(params.id);
    if (!done) {
      return NextResponse.json({ error: "Edit not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to ${action} edit.`, detail: String(err) },
      { status: 500 }
    );
  }
}
