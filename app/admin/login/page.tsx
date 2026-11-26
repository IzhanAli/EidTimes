import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import AdminLoginForm from "@/components/admin/AdminLoginForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin sign in — Eidgah Times",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <main className="min-h-screen grid place-items-center px-4 py-12">
      <div className="w-full max-w-sm bg-paper border border-paper-line rounded-xl shadow-2xl">
        <div className="rounded-t-xl bg-emerald-soft/40 border-b border-paper-line px-6 py-5">
          <div className="eyebrow">Eidgah Times</div>
          <h1 className="font-serif text-2xl text-ink mt-1">Admin sign in</h1>
        </div>
        <AdminLoginForm />
      </div>
    </main>
  );
}
