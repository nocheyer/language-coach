import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { requestLearner, SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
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
};

export async function loadLearner(id: string): Promise<Learner | null> {
  const rows = (await sql`select id, name, language, native_language, level, partner_name, agent_id, program_start::text, profile
                          from learners where id = ${id}`) as unknown as Learner[];
  if (!rows[0]) return null;
  // The level the coach has measured most recently wins over the starting level.
  return { ...rows[0], level: await getKv<string>(id, "level", rows[0].level) };
}

/** Server components: the logged-in learner (the proxy already sent anyone else to /login). */
export async function currentLearner(): Promise<Learner> {
  const c = await cookies();
  const id = await verifySessionToken(c.get(SESSION_COOKIE)?.value);
  const l = id ? await loadLearner(id) : null;
  if (!l) redirect("/login");
  return l;
}

/** API routes: the learner this request acts for (cookie, or the tools' bearer key + ?learner=), or null. */
export async function apiLearner(req: NextRequest): Promise<Learner | null> {
  const id = await requestLearner(req);
  return id ? loadLearner(id) : null;
}
