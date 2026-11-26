"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, MagnifyingGlass, MapPin, Trash, X } from "@phosphor-icons/react";
import type { EditRequestRow, EidgahFields, ReportRow } from "@/lib/db";
import type { Eidgah } from "@/lib/types";
import { VENUE_TYPES, formatTime12h } from "@/lib/types";
import { countryName } from "@/lib/countries";

type Tab = "edits" | "reports" | "listings";

const FIELD_LABELS: Record<keyof EidgahFields, string> = {
  name: "Name",
  venue_type: "Venue type",
  city: "City",
  country: "Country",
  area: "Area",
  fitr_time: "Eid al-Fitr",
  adha_time: "Eid al-Adha",
  lat: "Latitude",
  lng: "Longitude",
  notes: "Notes",
};

function formatField(key: keyof EidgahFields, v: EidgahFields[keyof EidgahFields]): string {
  if (v == null || v === "") return "—";
  if (key === "venue_type") return VENUE_TYPES.find((t) => t.value === v)?.label ?? String(v);
  if (key === "country") return countryName(String(v));
  if (key === "fitr_time" || key === "adha_time") return formatTime12h(String(v));
  return String(v);
}

/** Fields whose value the edit actually changes (coordinates compared numerically). */
function changedFields(e: EditRequestRow): (keyof EidgahFields)[] {
  return (Object.keys(FIELD_LABELS) as (keyof EidgahFields)[]).filter((k) => {
    const a = e.current[k] ?? null;
    const b = e.proposed[k] ?? null;
    return k === "lat" || k === "lng" ? Number(a) !== Number(b) : a !== b;
  });
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Place({ city, country }: { city: string; country: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
      <MapPin size={13} weight="fill" className="text-emerald" />
      {city}, {countryName(country)}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="border border-dashed border-paper-line rounded-sm px-6 py-10 text-center bg-paper-card text-sm text-ink-muted">
      {children}
    </div>
  );
}

export default function AdminPanel({
  edits: initialEdits,
  reports: initialReports,
  listings: initialListings,
}: {
  edits: EditRequestRow[];
  reports: ReportRow[];
  listings: Eidgah[];
}) {
  const [tab, setTab] = useState<Tab>(initialEdits.length || !initialReports.length ? "edits" : "reports");
  const [edits, setEdits] = useState(initialEdits);
  const [reports, setReports] = useState(initialReports);
  const [listings, setListings] = useState(initialListings);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Run an admin request; on success (or 404 = already handled) apply `onDone`. */
  async function act(key: string, url: string, init: RequestInit, onDone: () => void) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(url, init);
      if (!res.ok && res.status !== 404) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || "Something went wrong.");
        return;
      }
      onDone();
    } catch {
      setError("Request failed. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  function resolveEdit(e: EditRequestRow, action: "approve" | "reject") {
    act(
      `edit-${e.id}`,
      `/api/admin/edits/${e.id}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      },
      () => {
        setEdits((xs) => xs.filter((x) => x.id !== e.id));
        if (action === "approve") {
          setListings((ls) => ls.map((l) => (l.id === e.eidgah_id ? { ...l, ...e.proposed } : l)));
          setReports((rs) =>
            rs.map((r) =>
              r.eidgah_id === e.eidgah_id
                ? { ...r, eidgah_name: e.proposed.name, city: e.proposed.city, country: e.proposed.country }
                : r
            )
          );
        }
      }
    );
  }

  function dismissReport(r: ReportRow) {
    act(`report-${r.id}`, `/api/admin/reports/${r.id}`, { method: "DELETE" }, () =>
      setReports((rs) => rs.filter((x) => x.id !== r.id))
    );
  }

  function deleteListing(id: string, name: string) {
    if (!window.confirm(`Delete "${name}"? Its reports and pending edits are removed too. This can't be undone.`)) {
      return;
    }
    act(`listing-${id}`, `/api/admin/eidgahs/${id}`, { method: "DELETE" }, () => {
      setListings((ls) => ls.filter((l) => l.id !== id));
      setReports((rs) => rs.filter((r) => r.eidgah_id !== id));
      setEdits((es) => es.filter((e) => e.eidgah_id !== id));
    });
  }

  const filteredListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return listings;
    return listings.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q) ||
        (l.area ?? "").toLowerCase().includes(q)
    );
  }, [listings, query]);

  const tabs: { value: Tab; label: string; count: number }[] = [
    { value: "edits", label: "Pending edits", count: edits.length },
    { value: "reports", label: "Reports", count: reports.length },
    { value: "listings", label: "Listings", count: listings.length },
  ];

  return (
    <div className="space-y-5">
      <div role="tablist" className="inline-flex border border-paper-line rounded-sm overflow-hidden bg-paper-card">
        {tabs.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={`px-3 sm:px-4 h-9 text-sm inline-flex items-center gap-2 transition ${
              tab === t.value ? "bg-ink text-paper" : "text-ink hover:bg-emerald-soft/50"
            }`}
          >
            {t.label}
            <span
              className={`text-[11px] rounded-full px-1.5 min-w-[1.25rem] ${
                tab === t.value ? "bg-paper/20" : "bg-paper-line/70 text-ink-muted"
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <div className="text-sm text-plum bg-plum-soft border border-plum/30 px-3 py-2 rounded-sm">
          {error}
        </div>
      )}

      {tab === "edits" &&
        (edits.length ? (
          <ul className="space-y-3">
            {edits.map((e) => {
              const fields = changedFields(e);
              const isBusy = busy === `edit-${e.id}`;
              return (
                <li key={e.id} className="bg-paper-card border border-paper-line rounded-sm p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                      <h2 className="font-serif text-lg text-ink">{e.current.name}</h2>
                      <Place city={e.current.city} country={e.current.country} />
                    </div>
                    <span className="text-xs text-ink-subtle">{formatWhen(e.created_at)}</span>
                  </div>

                  {fields.length ? (
                    <dl className="mt-3 divide-y divide-paper-line/70 border-y border-paper-line/70">
                      {fields.map((k) => (
                        <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2 text-sm">
                          <dt className="field-label pt-0.5">{FIELD_LABELS[k]}</dt>
                          <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 break-words">
                            <span className="text-ink-muted line-through decoration-plum/50">
                              {formatField(k, e.current[k])}
                            </span>
                            <ArrowRight size={13} className="text-ink-subtle shrink-0" />
                            <span className="text-ink font-medium">{formatField(k, e.proposed[k])}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-3 text-sm text-ink-muted">No changes from the current listing.</p>
                  )}

                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => resolveEdit(e, "reject")}
                      disabled={isBusy}
                      className="btn btn-ghost h-8 px-2.5 text-xs"
                    >
                      <X size={14} weight="bold" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveEdit(e, "approve")}
                      disabled={isBusy}
                      className="btn btn-primary h-8 px-3 text-xs"
                    >
                      <Check size={14} weight="bold" /> {isBusy ? "Saving…" : "Approve"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>No edits waiting for review.</Empty>
        ))}

      {tab === "reports" &&
        (reports.length ? (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li
                key={r.id}
                className="bg-paper-card border border-paper-line rounded-sm p-4 flex flex-col sm:flex-row sm:items-start gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-serif text-lg text-ink">{r.eidgah_name}</h2>
                    <Place city={r.city} country={r.country} />
                  </div>
                  <p className="text-sm text-ink mt-2 whitespace-pre-wrap break-words">{r.message}</p>
                  <div className="text-xs text-ink-subtle mt-2">{formatWhen(r.created_at)}</div>
                </div>
                <div className="flex gap-2 shrink-0 self-end sm:self-start">
                  <button
                    type="button"
                    onClick={() => deleteListing(r.eidgah_id, r.eidgah_name)}
                    disabled={busy === `listing-${r.eidgah_id}`}
                    className="btn btn-ghost h-8 px-2.5 text-xs text-plum"
                  >
                    <Trash size={14} /> Delete listing
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissReport(r)}
                    disabled={busy === `report-${r.id}`}
                    className="btn btn-ghost h-8 px-2.5 text-xs"
                    title="Remove this report once it's handled"
                  >
                    <Check size={14} weight="bold" /> Dismiss
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No open reports.</Empty>
        ))}

      {tab === "listings" && (
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <MagnifyingGlass
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle pointer-events-none"
            />
            <input
              className="field-input pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, city or area"
              aria-label="Search listings"
            />
          </div>
          {filteredListings.length ? (
            <ul className="bg-paper-card border border-paper-line rounded-sm divide-y divide-paper-line">
              {filteredListings.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm text-ink truncate">{l.name}</div>
                    <div className="text-xs text-ink-muted truncate">
                      {[l.area, l.city, countryName(l.country)].filter(Boolean).join(", ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteListing(l.id, l.name)}
                    disabled={busy === `listing-${l.id}`}
                    className="btn btn-ghost h-8 px-2.5 text-xs text-plum shrink-0"
                  >
                    <Trash size={14} /> Delete
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{query.trim() ? "No listings match." : "No listings yet."}</Empty>
          )}
        </div>
      )}
    </div>
  );
}
