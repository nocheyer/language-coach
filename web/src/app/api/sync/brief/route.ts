import { NextRequest } from "next/server";
import { toolsLearner, unauthorized } from "@/lib/auth";
import { weekFocus } from "@/lib/coach";
import { sql } from "@/lib/db";
import { loadLearner } from "@/lib/learner";
import { DEFAULT_TZ, todayForRequest } from "@/lib/time";

// What the daily episode brief (tools/daily.py) needs: level, recent feedback, the week's focus, recent activity.
export async function GET(req: NextRequest) {
  const id = await toolsLearner(req);
  const l = id ? await loadLearner(id) : null;
  if (!l) return unauthorized();
  const today = req.nextUrl.searchParams.get("date") ?? todayForRequest(req);
  const recent = await sql`select kind, title, created_at, duration_s, feedback->'one_focus' as one_focus,
      feedback->'error_tags' as error_tags, feedback->'level_estimate' as level_estimate, feedback->'corrections' as corrections
    from sessions where learner = ${l.id} and kind in ('memo','talk') and status = 'done' order by created_at desc limit 8`;
  const days = await sql`select (created_at at time zone ${DEFAULT_TZ})::date::text as d, count(*)::int as n
    from sessions where learner = ${l.id} and created_at > now() - interval '14 days' and kind <> 'ask' group by 1 order by 1 desc`;
  return Response.json({ today, learner: l.id, language: l.language, native_language: l.native_language, level: l.level, week: weekFocus(l, today), recent, active_days: days });
}
