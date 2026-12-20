import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";
import { apiLearner } from "@/lib/learner";
import { grade } from "@/lib/srs";
import { todayForRequest } from "@/lib/time";

// POST {results: [{id, ok}]} at the end of a drill; logs one 'drill' session.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  const results: { id: string; ok: boolean }[] = Array.isArray(b?.results) ? b.results.slice(0, 60) : [];
  const today = todayForRequest(req);
  for (const r of results) await grade(l.id, String(r.id), !!r.ok, today);
  const right = results.filter((r) => r.ok).length;
  if (results.length) {
    await sql`insert into sessions (learner, kind, title, status, feedback)
              values (${l.id}, 'drill', ${`${results.length} phrases`}, 'done', ${JSON.stringify({ drill: { right, wrong: results.length - right } })}::jsonb)`;
  }
  return Response.json({ ok: true, right, wrong: results.length - right });
}
