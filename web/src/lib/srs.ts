import { sql, type Card } from "@/lib/db";
import { addDays } from "@/lib/time";

// Same scheduler as tools/srs.py: steps in days until the next review. Every query is scoped to one learner.
export const STEPS = [0, 1, 3, 7, 14, 30, 60, 120];
export const REGISTERS = ["neutral", "familiar", "slang", "vulgar"];

/** Duplicate check key: no accents, no punctuation, any script (letters and digits in every alphabet count). */
function norm(s: string) {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

export async function allCards(learner: string): Promise<Card[]> {
  return (await sql`select id, target, native, note, register, tags, source, added::text, step, due::text, reviews, misses,
                     last::text, audio_url from cards where learner = ${learner} order by id`) as unknown as Card[];
}

/** Today's drill: due reviews first (missed ones on top), then up to maxNew new cards. */
export async function dueForDrill(learner: string, today: string, n = 15, maxNew = 6): Promise<Card[]> {
  const cards = (await allCards(learner)).filter((c) => c.due <= today);
  const reviews = cards
    .filter((c) => c.step > 0)
    .sort((a, b) => b.misses - a.misses || a.due.localeCompare(b.due) || a.id.localeCompare(b.id))
    .slice(0, n);
  const fresh = cards.filter((c) => c.step === 0).slice(0, Math.max(0, Math.min(maxNew, n - reviews.length)));
  return [...reviews, ...fresh];
}

export async function grade(learner: string, id: string, ok: boolean, today: string) {
  const rows = (await sql`select step from cards where learner = ${learner} and id = ${id}`) as { step: number }[];
  if (!rows.length) return;
  const step = ok ? Math.min(rows[0].step + 1, STEPS.length - 1) : 1;
  const due = addDays(today, ok ? STEPS[step] : 1);
  await sql`update cards set step = ${step}, due = ${due}, reviews = reviews + 1, misses = misses + ${ok ? 0 : 1},
            last = ${today}, updated_at = now() where learner = ${learner} and id = ${id}`;
}

export async function addCard(
  learner: string,
  c: { target: string; native: string; note?: string; register?: string; tags?: string[]; source?: string },
  today: string
): Promise<{ id: string; added: boolean }> {
  const existing = (await sql`select id, target from cards where learner = ${learner}`) as { id: string; target: string }[];
  const key = norm(c.target);
  const dup = existing.find((e) => norm(e.target) === key);
  if (dup) return { id: dup.id, added: false };
  const n = Math.max(0, ...existing.map((e) => Number(e.id.slice(1)) || 0)) + 1;
  const id = `c${String(n).padStart(4, "0")}`;
  const reg = REGISTERS.includes(c.register ?? "") ? c.register : "familiar";
  await sql`insert into cards (learner, id, target, native, note, register, tags, source, added, step, due)
            values (${learner}, ${id}, ${c.target.trim().slice(0, 300)}, ${c.native.trim().slice(0, 300)}, ${(c.note ?? "").slice(0, 300)}, ${reg},
                    ${c.tags ?? []}, ${(c.source ?? "app").slice(0, 80)}, ${today}, 0, ${today})`;
  return { id, added: true };
}

export async function deckStats(learner: string, today: string) {
  const r = (await sql`select count(*)::int as total,
      count(*) filter (where step >= 4)::int as known,
      count(*) filter (where step between 1 and 3)::int as learning,
      count(*) filter (where step = 0)::int as fresh,
      count(*) filter (where due <= ${today})::int as due
    from cards where learner = ${learner}`) as { total: number; known: number; learning: number; fresh: number; due: number }[];
  return r[0];
}
