import { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { apiLearner } from "@/lib/learner";

// POST {current, next}: change your own password (8+ characters).
export async function POST(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l || req.headers.get("authorization")) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { current, next } = await req.json().catch(() => ({}));
  if (typeof next !== "string" || next.length < 8) return Response.json({ error: "New password must be at least 8 characters" }, { status: 400 });
  const [row] = (await sql`select password_hash from learners where id = ${l.id}`) as { password_hash: string }[];
  if (typeof current !== "string" || !(await verifyPassword(current, row.password_hash))) {
    await new Promise((r) => setTimeout(r, 700));
    return Response.json({ error: "Current password is wrong" }, { status: 401 });
  }
  await sql`update learners set password_hash = ${await hashPassword(next)} where id = ${l.id}`;
  return Response.json({ ok: true });
}
