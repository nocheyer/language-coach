import { NextRequest } from "next/server";
import { toolsLearner, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allCards } from "@/lib/srs";

// tools/srs.py reads and writes a learner's deck here (bearer + ?learner=). POST upserts full card rows by id.
export async function GET(req: NextRequest) {
  const l = await toolsLearner(req);
  if (!l) return unauthorized();
  return Response.json({ cards: await allCards(l) });
}

type In = { id: string; target: string; native: string; note?: string; register?: string; tags?: string[]; source?: string; added?: string;
  step?: number; due?: string; reviews?: number; misses?: number; last?: string | null; audio_url?: string | null };

export async function POST(req: NextRequest) {
  const l = await toolsLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  const cards: In[] = Array.isArray(b?.cards) ? b.cards : [];
  for (const c of cards) {
    if (!c.id || !c.target || !c.native) continue;
    await sql`insert into cards (learner, id, target, native, note, register, tags, source, added, step, due, reviews, misses, last, audio_url, updated_at)
      values (${l}, ${c.id}, ${c.target}, ${c.native}, ${c.note ?? ""}, ${c.register ?? "neutral"}, ${c.tags ?? []}, ${c.source ?? ""},
              ${c.added ?? null}::date, ${c.step ?? 0}, coalesce(${c.due ?? null}::date, current_date), ${c.reviews ?? 0}, ${c.misses ?? 0}, ${c.last ?? null}::date,
              ${c.audio_url ?? null}, now())
      on conflict (learner, id) do update set target = excluded.target, native = excluded.native, note = excluded.note, register = excluded.register,
        tags = excluded.tags, source = excluded.source, step = excluded.step, due = excluded.due, reviews = excluded.reviews,
        misses = excluded.misses, last = excluded.last, audio_url = coalesce(excluded.audio_url, cards.audio_url), updated_at = now()`;
  }
  return Response.json({ ok: true, upserted: cards.length });
}
