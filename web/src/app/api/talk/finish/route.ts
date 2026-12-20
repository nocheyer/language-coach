import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { RECAP_PROMPT, recordFeedback } from "@/lib/coach";
import { sql, type Feedback } from "@/lib/db";
import { getConversation } from "@/lib/eleven";
import { geminiJson } from "@/lib/gemini";
import { apiLearner } from "@/lib/learner";
import { scenariosFor } from "@/lib/scenarios";
import { todayForRequest } from "@/lib/time";

export const maxDuration = 300;

// POST {conversationId, scenario}: wait for the transcript, check the call was with THIS learner's agent, write the recap.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  const convId = String(b?.conversationId ?? "");
  if (!/^conv_[A-Za-z0-9]+$/.test(convId)) return Response.json({ error: "conversationId required" }, { status: 400 });
  const today = todayForRequest(req);
  const list = scenariosFor(l.language, l.name, l.partner_name);
  const sc = list.find((s) => s.id === b.scenario) ?? list[0];
  const existing = (await sql`select id, status, learner from sessions where conversation_id = ${convId}`) as { id: string; status: string; learner: string }[];
  if (existing.length && existing[0].learner !== l.id) return Response.json({ error: "not found" }, { status: 404 });
  if (existing.length && existing[0].status === "done") return Response.json({ id: existing[0].id });
  try {
    let conv = await getConversation(convId);
    if (conv.agentId !== l.agent_id) return Response.json({ error: "not found" }, { status: 404 });
    const id =
      existing[0]?.id ??
      ((await sql`insert into sessions (learner, kind, title, conversation_id, status) values (${l.id}, 'talk', ${sc.label}, ${convId}, 'pending')
                  returning id`) as { id: string }[])[0].id;
    for (let i = 0; i < 20 && conv.status !== "done" && conv.status !== "failed"; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      conv = await getConversation(convId);
    }
    const turns = conv.transcript.filter((t) => t.message && t.message.trim()).map((t) => ({ role: t.role, message: t.message }));
    await sql`update sessions set transcript = ${JSON.stringify(turns)}::jsonb, duration_s = ${Math.round(conv.duration)} where learner = ${l.id} and id = ${id}`;
    if (turns.filter((t) => t.role === "user").length < 2) {
      await sql`update sessions set status = 'done', feedback = ${JSON.stringify({ summary: "Too short to review: say a few things next time and the recap will have more to work with." })}::jsonb
                where learner = ${l.id} and id = ${id}`;
      return Response.json({ id });
    }
    const text = turns.map((t) => `${t.role === "user" ? "LEARNER" : "PARTNER"}: ${t.message}`).join("\n");
    const { out } = await geminiJson<Feedback>(RECAP_PROMPT(l, text, sc.label));
    const added = await recordFeedback(l.id, id, out, today, "talk");
    return Response.json({ id, added });
  } catch (e) {
    const msg = (e as Error).message;
    await sql`update sessions set status = 'error', error = ${msg} where learner = ${l.id} and conversation_id = ${convId}`;
    return Response.json({ error: msg }, { status: 500 });
  }
}
