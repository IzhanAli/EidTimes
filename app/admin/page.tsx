import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import {
  listEditRequests,
  listEidgahs,
  listReports,
  type EditRequestRow,
  type ReportRow,
} from "@/lib/db";
import type { Eidgah } from "@/lib/types";
import AdminPanel from "@/components/admin/AdminPanel";
import AdminSignOut from "@/components/admin/AdminSignOut";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin — Eidgah Times",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");

  let edits: EditRequestRow[] = [];
  let reports: ReportRow[] = [];
  let listings: Eidgah[] = [];
  let loadError = false;
  try {
    [edits, reports, listings] = await Promise.all([
      listEditRequests(),
      listReports(),
      listEidgahs(),
    ]);
  } catch {
    loadError = true;
  }

  return (
    <>
      <header className="border-b border-paper-line bg-[#AAC3CA] sticky top-0 z-30">
        <div className="container-narrow py-4 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3 min-w-0">
            <Link href="/" className="font-serif text-lg text-ink whitespace-nowrap">
              Eidgah Times
            </Link>
            <span className="eyebrow">Admin</span>
          </div>
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <span className="hidden sm:inline">
              Signed in as <span className="text-ink">{admin.username}</span>
            </span>
            <AdminSignOut />
          </div>
        </div>
      </header>

      <main className="container-narrow py-8">
        <h1 className="font-serif text-2xl text-ink mb-5">Moderation</h1>
        {loadError ? (
          <div className="text-sm text-plum bg-plum-soft border border-plum/30 px-4 py-3 rounded-sm">
            Couldn&apos;t load the admin data. Check the database connection and that{" "}
            <code>npm run db:init</code> has been run.
          </div>
        ) : (
          <AdminPanel edits={edits} reports={reports} listings={listings} />
        )}
      </main>
    </>
  );
}
