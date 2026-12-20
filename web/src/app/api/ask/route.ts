import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { ASK_PROMPT } from "@/lib/coach";
import { sql } from "@/lib/db";
import { geminiJson } from "@/lib/gemini";
import { apiLearner } from "@/lib/learner";

export const maxDuration = 60;

// POST {q}: "what does X mean / how do I say X" in the learner's language. Cards are suggestions; the app adds on tap.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  const q = String(b?.q ?? "").trim().slice(0, 500);
  if (!q) return Response.json({ error: "q required" }, { status: 400 });
  try {
    const { out } = await geminiJson<{ answer_md: string; cards: { target: string; native: string; register?: string }[] }>(ASK_PROMPT(l, q), { fast: true });
    await sql`insert into sessions (learner, kind, title, prompt, status, feedback) values (${l.id}, 'ask', ${q.slice(0, 80)}, ${q}, 'done', ${JSON.stringify(out)}::jsonb)`;
    return Response.json(out);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
