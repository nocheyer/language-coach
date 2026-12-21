import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_S, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";

// Lockout: after MAX_FAILS wrong passwords in a row, a learner is locked for 15 minutes, doubled for each further
// failure, capped at 24 hours. A correct password resets the count.
// Every failure (unknown name, wrong password, locked) gets the same 401 text after the same minimum time, so the
// response never reveals which names exist or whether an account is locked.
const MAX_FAILS = 5;
const FAIL_FLOOR_MS = 1000;

// POST {name, password}
export async function POST(req: NextRequest) {
  const started = Date.now();
  const fail = async () => {
    await new Promise((r) => setTimeout(r, Math.max(0, started + FAIL_FLOOR_MS - Date.now())));
    return NextResponse.json({ error: "Wrong name or password" }, { status: 401 });
  };

  const { name, password } = await req.json().catch(() => ({}));
  const who = typeof name === "string" ? name.trim().toLowerCase() : "";
  if (!who || who.length > 100 || typeof password !== "string" || !password || password.length > 1024) return fail();

  const matches = (await sql`select id from learners where lower(id) = ${who} or lower(name) = ${who}`) as { id: string }[];
  if (matches.length !== 1) return fail();
  const id = matches[0].id;

  // Count the attempt BEFORE checking the password, in one statement that also refuses while locked. Postgres
  // re-checks the WHERE after taking the row lock, so a burst of parallel guesses can't slip past the limit.
  const claimed = (await sql`
    update learners set
      failed_logins = failed_logins + 1,
      locked_until = case when failed_logins + 1 >= ${MAX_FAILS}::int
        then now() + least(interval '15 minutes' * power(2, least(failed_logins + 1 - ${MAX_FAILS}::int, 7)), interval '24 hours')
        else null end
    where id = ${id} and (locked_until is null or locked_until <= now())
    returning password_hash, session_version`) as { password_hash: string; session_version: number }[];
  if (claimed.length !== 1) return fail(); // locked: the password is not even checked
  if (!(await verifyPassword(password, claimed[0].password_hash))) return fail();

  await sql`update learners set failed_logins = 0, locked_until = null where id = ${id}`;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(req.url).protocol.replace(":", "");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(id, claimed[0].session_version), {
    httpOnly: true, secure: proto === "https", sameSite: "lax", maxAge: SESSION_MAX_AGE_S, path: "/",
  });
  return res;
}
