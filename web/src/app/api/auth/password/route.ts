import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, hashPassword, PASSWORD_MIN, SESSION_COOKIE, SESSION_MAX_AGE_S, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { apiLearner } from "@/lib/learner";

// POST {current, next}: change your own password. It also logs out every other device: session_version goes up, so
// older cookies stop working, and this device gets a fresh cookie with the new version.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l || req.headers.get("authorization")) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { current, next } = await req.json().catch(() => ({}));
  if (typeof next !== "string" || next.length < PASSWORD_MIN || next.length > 1024) {
    return Response.json({ error: `New password must be at least ${PASSWORD_MIN} characters` }, { status: 400 });
  }
  const [row] = (await sql`select password_hash from learners where id = ${l.id}`) as { password_hash: string }[];
  if (typeof current !== "string" || !(await verifyPassword(current, row.password_hash))) {
    await new Promise((r) => setTimeout(r, 700));
    return Response.json({ error: "Current password is wrong" }, { status: 401 });
  }
  const [u] = (await sql`update learners set password_hash = ${await hashPassword(next)}, session_version = session_version + 1,
                          failed_logins = 0, locked_until = null
                        where id = ${l.id} returning session_version`) as { session_version: number }[];
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(req.url).protocol.replace(":", "");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(l.id, u.session_version), {
    httpOnly: true, secure: proto === "https", sameSite: "lax", maxAge: SESSION_MAX_AGE_S, path: "/",
  });
  return res;
}
