import { sql, type Episode } from "@/lib/db";
import { addDays, dateIn } from "@/lib/time";

/** The newest episode dated today or earlier in the viewer's timezone (tomorrow's may already be rendered). */
export async function latestEpisode(learner: string, today: string): Promise<Episode | null> {
  const rows = (await sql`select date::text, title, level, scene, module, script, audio_url, duration_s, drilled
                          from episodes where learner = ${learner} and date <= ${today} order by date desc limit 1`) as unknown as Episode[];
  return rows[0] ?? null;
}

export async function episodeOn(learner: string, date: string): Promise<Episode | null> {
  const rows = (await sql`select date::text, title, level, scene, module, script, audio_url, duration_s, drilled
                          from episodes where learner = ${learner} and date = ${date}`) as unknown as Episode[];
  return rows[0] ?? null;
}

export async function recentEpisodes(learner: string, today: string, limit = 30) {
  return (await sql`select date::text, title, level, duration_s from episodes where learner = ${learner} and date <= ${today}
                    order by date desc limit ${limit}`) as { date: string; title: string; level: string | null; duration_s: number | null }[];
}

/** Which of the four daily blocks are done today, the streak, and minutes talked this week. */
export async function dayStatus(learner: string, tz: string) {
  const today = dateIn(tz);
  const rows = (await sql`select kind, (created_at at time zone ${tz})::date::text as d, coalesce(duration_s, 0)::int as s
                          from sessions where learner = ${learner} and created_at > now() - interval '120 days'
                          and status = 'done' and kind <> 'ask'`) as { kind: string; d: string; s: number }[];
  const todayKinds = new Set(rows.filter((r) => r.d === today).map((r) => r.kind));
  const days = new Set(rows.map((r) => r.d));
  let streak = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) {
    streak++;
    d = addDays(d, -1);
  }
  const weekAgo = addDays(today, -6);
  const talkMin = Math.round(rows.filter((r) => r.kind === "talk" && r.d >= weekAgo).reduce((a, r) => a + r.s, 0) / 60);
  return { today, listened: todayKinds.has("listen"), talked: todayKinds.has("talk"), drilled: todayKinds.has("drill"), memo: todayKinds.has("memo"), streak, talkMinWeek: talkMin };
}
