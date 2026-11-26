import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { sql } from "@vercel/postgres";

export const SESSION_COOKIE = "eidgah_admin";
const SESSION_DAYS = 7;

// Passwords are bcrypt hashes made by pgcrypto, so an admin can be created straight
// from a SQL editor:
//   INSERT INTO admin_users (username, password_hash)
//   VALUES ('admin', crypt('<password>', gen_salt('bf', 12)));

// A bcrypt salt for unknown usernames, so a miss costs the same as a real check.
const DUMMY_BCRYPT_SALT = "$2a$12$eidgahtimesdummysaltxu";

// Only a hash of the session token is stored, so a DB leak can't be replayed as a login.
function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type AdminUser = { id: string; username: string };

/** Check credentials; returns the user on success. Hashes even for unknown users to keep timing flat. */
export async function authenticate(username: string, password: string): Promise<AdminUser | null> {
  const { rows } = await sql<{ id: string | null; username: string | null; ok: boolean }>`
    SELECT u.id, u.username,
           COALESCE(u.password_hash, '') = crypt(${password}, COALESCE(u.password_hash, ${DUMMY_BCRYPT_SALT})) AS ok
    FROM (SELECT 1) AS one
    LEFT JOIN admin_users u ON u.username = ${username}
  `;
  const row = rows[0];
  return row?.ok && row.id && row.username ? { id: row.id, username: row.username } : null;
}

/** Create a session row and return the raw token to put in the cookie. */
export async function createSession(userId: string): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await sql`
    INSERT INTO admin_sessions (token_hash, user_id, expires_at)
    VALUES (${tokenHash(token)}, ${userId}, ${expires.toISOString()})
  `;
  return { token, expires };
}

export async function deleteSession(token: string): Promise<void> {
  await sql`DELETE FROM admin_sessions WHERE token_hash = ${tokenHash(token)}`;
}

/** The signed-in admin for this request, or null. Safe to call from pages and route handlers. */
export async function currentAdmin(): Promise<AdminUser | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { rows } = await sql<AdminUser>`
      SELECT u.id, u.username
      FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > NOW()
      LIMIT 1
    `;
    return rows[0] ?? null;
  } catch {
    return null;
  }
}
