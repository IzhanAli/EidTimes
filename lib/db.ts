import { sql } from "@vercel/postgres";
import type { Eidgah, NewEidgah, NewReport, Occasion, SiteConfig } from "./types";
import { DEFAULT_SITE_CONFIG } from "./types";
import {
  mockListEidgahs,
  mockCreateEidgah,
  mockGetSiteConfig,
} from "./mock-db";

// ─── REMOVABLE MOCK DB ──────────────────────────────────────────────────────
// With no Postgres connection configured (e.g. local dev), fall back to the
// in-memory mock store so the app has data to show. Set USE_MOCK_DB=0 to force
// the real database even without a URL. To remove: delete this block, the
// `mock-db.ts` file, and the import above.
const USE_MOCK =
  process.env.USE_MOCK_DB === "1" ||
  (process.env.USE_MOCK_DB !== "0" && !process.env.POSTGRES_URL);
// ────────────────────────────────────────────────────────────────────────────

export async function listEidgahs(): Promise<Eidgah[]> {
  if (USE_MOCK) return mockListEidgahs();
  const { rows } = await sql<Eidgah>`
    SELECT id, name, city, country, area, venue_type, fitr_time, adha_time,
           lat::float8 AS lat, lng::float8 AS lng,
           notes, created_at
    FROM eidgahs
    ORDER BY country ASC, city ASC, name ASC
  `;
  return rows;
}

/**
 * Site config (e.g. which Eid is active), read from the database so it can be
 * changed remotely without a redeploy. Falls back to the default on any error.
 */
export async function getSiteConfig(): Promise<SiteConfig> {
  if (USE_MOCK) return mockGetSiteConfig();
  try {
    const { rows } = await sql<{ value: string }>`
      SELECT value FROM app_config WHERE key = 'active_occasion' LIMIT 1
    `;
    const value = rows[0]?.value as Occasion | undefined;
    if (value === "eid_al_fitr" || value === "eid_al_adha") {
      return { activeOccasion: value };
    }
  } catch {
    // table may not exist yet — fall through to default
  }
  return DEFAULT_SITE_CONFIG;
}

export async function createEidgah(input: NewEidgah): Promise<Eidgah> {
  if (USE_MOCK) return mockCreateEidgah(input);
  const { rows } = await sql<Eidgah>`
    INSERT INTO eidgahs (
      name, city, country, area, venue_type, fitr_time, adha_time,
      lat, lng, notes
    )
    VALUES (
      ${input.name},
      ${input.city},
      ${input.country},
      ${input.area},
      ${input.venue_type},
      ${input.fitr_time},
      ${input.adha_time},
      ${input.lat},
      ${input.lng},
      ${input.notes}
    )
    RETURNING id, name, city, country, area, venue_type, fitr_time, adha_time,
              lat::float8 AS lat, lng::float8 AS lng,
              notes, created_at
  `;
  return rows[0];
}

/** Store a visitor's report against a listing. Returns false if the listing doesn't exist. */
export async function createReport(eidgahId: string, input: NewReport): Promise<boolean> {
  // A malformed id would make Postgres throw on the UUID cast; treat it as not found.
  if (!/^[0-9a-f-]{36}$/i.test(eidgahId)) return false;
  const { rowCount } = await sql`
    INSERT INTO reports (eidgah_id, message)
    SELECT id, ${input.message} FROM eidgahs WHERE id = ${eidgahId}
  `;
  return (rowCount ?? 0) > 0;
}

export type ReportRow = {
  id: string;
  message: string;
  created_at: string;
  eidgah_id: string;
  eidgah_name: string;
  city: string;
  country: string;
};

/** All reports, newest first, with the listing they're about. Admin only. */
export async function listReports(): Promise<ReportRow[]> {
  const { rows } = await sql<ReportRow>`
    SELECT r.id::text AS id, r.message, r.created_at,
           e.id AS eidgah_id, e.name AS eidgah_name, e.city, e.country
    FROM reports r JOIN eidgahs e ON e.id = r.eidgah_id
    ORDER BY r.created_at DESC
  `;
  return rows;
}

/** Remove a handled report. Returns false if it was already gone. */
export async function deleteReport(id: string): Promise<boolean> {
  if (!/^\d+$/.test(id)) return false;
  const { rowCount } = await sql`DELETE FROM reports WHERE id = ${id}`;
  return (rowCount ?? 0) > 0;
}

export type EidgahFields = Omit<Eidgah, "id" | "created_at">;

/** Queue a visitor's edit for admin approval. Returns false if the listing doesn't exist. */
export async function createEditRequest(eidgahId: string, input: NewEidgah): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(eidgahId)) return false;
  const { rowCount } = await sql`
    INSERT INTO edit_requests (eidgah_id, proposed)
    SELECT id, ${JSON.stringify(input)}::jsonb FROM eidgahs WHERE id = ${eidgahId}
  `;
  return (rowCount ?? 0) > 0;
}

export type EditRequestRow = {
  id: string;
  created_at: string;
  eidgah_id: string;
  current: EidgahFields;
  proposed: EidgahFields;
};

/** Pending edits, oldest first, alongside the listing as it is now. Admin only. */
export async function listEditRequests(): Promise<EditRequestRow[]> {
  const { rows } = await sql<EditRequestRow>`
    SELECT r.id::text AS id, r.created_at, r.proposed, e.id AS eidgah_id,
           json_build_object(
             'name', e.name, 'city', e.city, 'country', e.country, 'area', e.area,
             'venue_type', e.venue_type, 'fitr_time', e.fitr_time, 'adha_time', e.adha_time,
             'lat', e.lat::float8, 'lng', e.lng::float8, 'notes', e.notes
           ) AS current
    FROM edit_requests r JOIN eidgahs e ON e.id = r.eidgah_id
    ORDER BY r.created_at ASC
  `;
  return rows;
}

/**
 * Apply a queued edit to its listing and clear it, in one statement so a
 * double-click can't apply it twice. Returns false if it was already handled.
 */
export async function approveEditRequest(id: string): Promise<boolean> {
  if (!/^\d+$/.test(id)) return false;
  const { rowCount } = await sql`
    WITH r AS (
      DELETE FROM edit_requests WHERE id = ${id} RETURNING eidgah_id, proposed
    )
    UPDATE eidgahs e SET
      name       = r.proposed->>'name',
      city       = r.proposed->>'city',
      country    = r.proposed->>'country',
      area       = r.proposed->>'area',
      venue_type = r.proposed->>'venue_type',
      fitr_time  = r.proposed->>'fitr_time',
      adha_time  = r.proposed->>'adha_time',
      lat        = (r.proposed->>'lat')::float8,
      lng        = (r.proposed->>'lng')::float8,
      notes      = r.proposed->>'notes'
    FROM r
    WHERE e.id = r.eidgah_id
  `;
  return (rowCount ?? 0) > 0;
}

/** Discard a queued edit. Returns false if it was already handled. */
export async function rejectEditRequest(id: string): Promise<boolean> {
  if (!/^\d+$/.test(id)) return false;
  const { rowCount } = await sql`DELETE FROM edit_requests WHERE id = ${id}`;
  return (rowCount ?? 0) > 0;
}

/** Remove a listing; its reports and pending edits go with it (ON DELETE CASCADE). */
export async function deleteEidgah(id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const { rowCount } = await sql`DELETE FROM eidgahs WHERE id = ${id}`;
  return (rowCount ?? 0) > 0;
}
