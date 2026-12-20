import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";
import { tts } from "@/lib/eleven";
import { pack } from "@/lib/i18n";
import { apiLearner } from "@/lib/learner";
import { mediaUrl, putPrivate } from "@/lib/media";

// GET ?id=c0001 → {url}. Generates the card's audio once (private store), then reuses it.
export async function GET(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const rows = (await sql`select target, audio_url from cards where learner = ${l.id} and id = ${id}`) as { target: string; audio_url: string | null }[];
  if (!rows.length) return Response.json({ error: "no card" }, { status: 404 });
  if (rows[0].audio_url) return Response.json({ url: mediaUrl(rows[0].audio_url) });
  const text = rows[0].target.replace(/\s*\[[^\]]+\]\s*/g, " ").trim();
  const voices = pack(l.language).drill_voices; // the same voices as the episode drill
  const audio = await tts(text, voices[(Number(id.slice(1)) || 0) % voices.length], l.language);
  const path = await putPrivate(`${l.id}/cards/${id}.mp3`, audio, "audio/mpeg");
  await sql`update cards set audio_url = ${path} where learner = ${l.id} and id = ${id}`;
  return Response.json({ url: mediaUrl(path) });
}
