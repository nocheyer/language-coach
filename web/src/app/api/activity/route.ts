import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";
import { apiLearner } from "@/lib/learner";
import { todayForRequest, tzForRequest } from "@/lib/time";

// POST {kind: 'listen', title}: the player reports a finished episode (once per day per episode).
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  if (b?.kind !== "listen") return Response.json({ error: "bad kind" }, { status: 400 });
  const title = String(b.title ?? "episode").slice(0, 120);
  const today = todayForRequest(req);
  const tz = tzForRequest(req);
  const dup = await sql`select 1 from sessions where learner = ${l.id} and kind = 'listen' and title = ${title}
                        and (created_at at time zone ${tz})::date = ${today}::date`;
  if (!dup.length) await sql`insert into sessions (learner, kind, title, status, duration_s) values (${l.id}, 'listen', ${title}, 'done', ${Number(b.durationS) || null})`;
  return Response.json({ ok: true });
}
