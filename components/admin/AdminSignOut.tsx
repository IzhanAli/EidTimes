"use client";

import { useRouter } from "next/navigation";
import { SignOut } from "@phosphor-icons/react";

export default function AdminSignOut() {
  const router = useRouter();
  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    router.replace("/admin/login");
    router.refresh();
  }
  return (
    <button type="button" onClick={signOut} className="btn btn-ghost h-8 px-2.5 text-xs">
      <SignOut size={14} /> Sign out
    </button>
  );
}
