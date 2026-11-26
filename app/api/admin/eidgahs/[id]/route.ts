import { NextResponse } from "next/server";
import { currentAdmin } from "@/lib/auth";
import { deleteEidgah } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Delete a listing along with its reports and pending edits. */
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await currentAdmin())) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const removed = await deleteEidgah(params.id);
    if (!removed) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to delete listing.", detail: String(err) },
      { status: 500 }
    );
  }
}
