import { NextRequest } from "next/server";
import { toolsLearner, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ownsPath } from "@/lib/media";

// tools/episode.py posts each rendered episode here after uploading the MP3 to the private store.
export async function POST(req: NextRequest) {
  const l = await toolsLearner(req);
  if (!l) return unauthorized();
  const e = await req.json().catch(() => null);
  if (!e?.date || !e?.title || !e?.script) return Response.json({ error: "date, title, script required" }, { status: 400 });
  if (e.audio_url && !ownsPath(l, e.audio_url)) return Response.json({ error: "audio path must be under the learner" }, { status: 400 });
  await sql`insert into episodes (learner, date, title, level, scene, module, script, audio_url, duration_s, drilled)
    values (${l}, ${e.date}, ${e.title}, ${e.level ?? null}, ${e.scene ?? null}, ${e.module ?? null}, ${JSON.stringify(e.script)}::jsonb,
            ${e.audio_url ?? null}, ${e.duration_s ?? null}, ${e.drilled ?? []})
    on conflict (learner, date) do update set title = excluded.title, level = excluded.level, scene = excluded.scene,
      module = excluded.module, script = excluded.script, audio_url = coalesce(excluded.audio_url, episodes.audio_url),
      duration_s = excluded.duration_s, drilled = excluded.drilled`;
  return Response.json({ ok: true });
}
