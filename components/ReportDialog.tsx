"use client";

import { useEffect, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import type { Eidgah } from "@/lib/types";

export default function ReportDialog({
  eidgah,
  onClose,
  onReported,
}: {
  eidgah: Eidgah;
  onClose: () => void;
  onReported: (id: string) => void;
}) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/eidgahs/${eidgah.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not send the report.");
        return;
      }
      setSent(true);
      onReported(eidgah.id);
    } catch {
      setError("Could not send the report. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-paper w-full sm:max-w-md rounded-t-xl sm:rounded-xl shadow-2xl border border-paper-line"
      >
        <div className="rounded-t-xl bg-plum-soft/60 border-b border-paper-line px-6 py-4">
          <div className="eyebrow">Report listing</div>
          <h2 id="report-title" className="font-serif text-xl text-ink mt-0.5 truncate">
            {eidgah.name}
          </h2>
        </div>

        {sent ? (
          <div className="px-6 py-8 text-center">
            <CheckCircle size={36} weight="fill" className="mx-auto text-emerald" />
            <p className="font-serif text-lg text-ink mt-2">Thanks for flagging this</p>
            <p className="text-sm text-ink-muted mt-1">We&apos;ll review it and fix the listing.</p>
            <button type="button" className="btn btn-primary mt-5" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 py-5 space-y-4">
            <textarea
              className="field-input min-h-[110px] resize-y text-sm"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={500}
              placeholder="What's wrong? e.g. wrong time, wrong location, no Eid prayer here, duplicate…"
              aria-label="What's wrong with this listing"
              autoFocus
              required
            />

            {error && (
              <div className="text-sm text-plum bg-plum-soft border border-plum/30 px-3 py-2 rounded-sm">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!message.trim() || submitting}
              >
                {submitting ? "Sending…" : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
