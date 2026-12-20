import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_S, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";

// POST {name, password}. Same answer for an unknown name or a wrong password, and a short delay on failure.
export async function POST(req: NextRequest) {
  const { name, password } = await req.json().catch(() => ({}));
  const who = typeof name === "string" ? name.trim().toLowerCase() : "";
  const rows = who && typeof password === "string"
    ? ((await sql`select id, password_hash from learners where lower(id) = ${who} or lower(name) = ${who}`) as { id: string; password_hash: string }[])
    : [];
  const ok = rows.length === 1 && (await verifyPassword(password, rows[0].password_hash));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ error: "Wrong name or password" }, { status: 401 });
  }
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(req.url).protocol.replace(":", "");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(rows[0].id), {
    httpOnly: true, secure: proto === "https", sameSite: "lax", maxAge: SESSION_MAX_AGE_S, path: "/",
  });
  return res;
}
