import { NextResponse } from "next/server";
import { authenticate, createSession, SESSION_COOKIE } from "@/lib/auth";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tight limits: guessing passwords should be slow.
const LOGIN_RULES = [
  { limit: 5, windowSec: 60 * 5 },
  { limit: 20, windowSec: 60 * 60 },
];

export async function POST(req: Request) {
  const limit = await rateLimit(clientIp(req), "login", LOGIN_RULES);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
  }

  try {
    const user = await authenticate(username, password);
    if (!user) {
      return NextResponse.json({ error: "Wrong username or password." }, { status: 401 });
    }
    const { token, expires } = await createSession(user.id);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: "Sign-in is unavailable right now.", detail: String(err) },
      { status: 500 }
    );
  }
}
