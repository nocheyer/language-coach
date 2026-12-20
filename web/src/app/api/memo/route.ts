import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { MEMO_PROMPT, recordFeedback } from "@/lib/coach";
import { setKv, sql, type Feedback } from "@/lib/db";
import { geminiJson } from "@/lib/gemini";
import { apiLearner } from "@/lib/learner";
import { putPrivate } from "@/lib/media";
import { todayForRequest } from "@/lib/time";

export const maxDuration = 300;

const MAX_BYTES = 4 * 1024 * 1024; // ~4 minutes of phone audio; Vercel caps request bodies at 4.5 MB

// POST multipart {audio, prompt?, title?, durationS?}: stored privately, then Gemini listens and writes the feedback.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "audio required" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Recording too long (max about 4 minutes)" }, { status: 413 });
  let mime = (file.type || "audio/mp4").split(";")[0];
  if (!mime.startsWith("audio/")) return Response.json({ error: "not audio" }, { status: 400 });
  if (mime === "audio/x-m4a" || mime === "audio/m4a") mime = "audio/mp4";
  const ext = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : "m4a";
  const prompt = String(form?.get("prompt") ?? "").slice(0, 600) || null;
  const title = String(form?.get("title") ?? "Voice memo").slice(0, 120);
  const durationS = Number(form?.get("durationS") ?? 0) || null;
  const today = todayForRequest(req);
  const data = Buffer.from(await file.arrayBuffer());
  const path = await putPrivate(`${l.id}/memos/${today}.${ext}`, data, mime);
  const [row] = (await sql`insert into sessions (learner, kind, title, prompt, audio_url, duration_s, status)
      values (${l.id}, 'memo', ${title}, ${prompt}, ${path}, ${durationS}, 'pending') returning id`) as { id: string }[];
  try {
    const ctx = prompt ? `\n\nThey were answering this prompt: "${prompt}"` : "";
    const { out, model } = await geminiJson<Feedback>(MEMO_PROMPT(l, ctx), { audio: { data, mime } });
    const added = await recordFeedback(l.id, row.id, { ...out, _model: model }, today, "memo");
    if (out.level_estimate?.cefr_speaking) await setKv(l.id, "level_last_memo", out.level_estimate);
    return Response.json({ id: row.id, added });
  } catch (e) {
    await sql`update sessions set status = 'error', error = ${(e as Error).message} where learner = ${l.id} and id = ${row.id}`;
    return Response.json({ id: row.id, error: (e as Error).message }, { status: 500 });
  }
}
