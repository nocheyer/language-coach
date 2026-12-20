import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { apiLearner } from "@/lib/learner";
import { mediaUrl } from "@/lib/media";
import { addCard, dueForDrill } from "@/lib/srs";
import { todayForRequest } from "@/lib/time";

// GET: today's drill. POST {target, native, register?, note?, tags?}: add a card (skips duplicates).
export async function GET(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const n = Math.min(30, Number(req.nextUrl.searchParams.get("n") ?? 15));
  const cards = await dueForDrill(l.id, todayForRequest(req), n, 6);
  return Response.json({ cards: cards.map((c) => ({ ...c, audio_url: mediaUrl(c.audio_url) })) });
}

export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  if (!b?.target || !b?.native) return Response.json({ error: "target and native required" }, { status: 400 });
  return Response.json(await addCard(l.id, { target: String(b.target), native: String(b.native), register: b.register, note: b.note, tags: Array.isArray(b.tags) ? b.tags.map(String) : [], source: b.source ?? "app" }, todayForRequest(req)));
}
