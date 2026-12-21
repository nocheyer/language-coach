import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { requestClaim, SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getKv, sql } from "@/lib/db";
import type { Lang } from "@/lib/i18n";

export type Learner = {
  id: string;
  name: string;
  language: Lang;
  native_language: string;
  level: string;
  partner_name: string;
  agent_id: string | null;
  program_start: string;
  profile: string;
  session_version: number;
};

export async function loadLearner(id: string): Promise<Learner | null> {
  const rows = (await sql`select id, name, language, native_language, level, partner_name, agent_id, program_start::text, profile,
                                 session_version
                          from learners where id = ${id}`) as unknown as Learner[];
  if (!rows[0]) return null;
  // The level the coach has measured most recently wins over the starting level.
  return { ...rows[0], level: await getKv<string>(id, "level", rows[0].level) };
}

/** Server components: the logged-in learner. The proxy checked the cookie's signature and expiry; this also checks its
 *  session version against the database, so a password change or `npm run logout-everywhere` ends old sessions. */
export async function currentLearner(): Promise<Learner> {
  const c = await cookies();
  const s = await verifySessionToken(c.get(SESSION_COOKIE)?.value);
  const l = s ? await loadLearner(s.id) : null;
  if (!s || !l || l.session_version !== s.version) redirect("/login");
  return l;
}

/** API routes: the learner this request acts for (cookie with a current session version, or the tools' bearer key +
 *  ?learner=), or null. */
export async function apiLearner(req: NextRequest): Promise<Learner | null> {
  const claim = await requestClaim(req);
  const l = claim ? await loadLearner(claim.id) : null;
  if (!claim || !l) return null;
  if (claim.version !== null && claim.version !== l.session_version) return null;
  return l;
}
