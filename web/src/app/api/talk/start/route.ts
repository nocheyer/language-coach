import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { talkVariables } from "@/lib/coach";
import { sql } from "@/lib/db";
import { conversationToken } from "@/lib/eleven";
import { apiLearner } from "@/lib/learner";
import { todayForRequest } from "@/lib/time";

// POST {scenario}: a WebRTC token for this learner's own partner agent, plus the variables its prompt needs.
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  if (!l.agent_id) return Response.json({ error: "no conversation partner set up for this account" }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const today = todayForRequest(req);
  let scene: string | undefined, prompt: string | undefined;
  if (b?.scenario === "episode") {
    const [ep] = (await sql`select script from episodes where learner = ${l.id} and date <= ${today} order by date desc limit 1`) as {
      script: { scene?: string; speaking_prompt?: { target?: string } };
    }[];
    scene = ep?.script?.scene;
    prompt = ep?.script?.speaking_prompt?.target;
  }
  try {
    const [token, dynamicVariables] = await Promise.all([conversationToken(l.agent_id), talkVariables(l, today, String(b?.scenario ?? "free"), scene, prompt)]);
    return Response.json({ token, dynamicVariables });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
