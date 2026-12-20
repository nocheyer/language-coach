import { NextRequest } from "next/server";
import { toolsLearner, unauthorized } from "@/lib/auth";
import { getKv, setKv } from "@/lib/db";

export async function GET(req: NextRequest) {
  const l = await toolsLearner(req);
  if (!l) return unauthorized();
  const k = req.nextUrl.searchParams.get("k") ?? "";
  return Response.json({ k, v: await getKv(l, k, null) });
}

export async function POST(req: NextRequest) {
  const l = await toolsLearner(req);
  if (!l) return unauthorized();
  const b = await req.json().catch(() => null);
  if (!b?.k) return Response.json({ error: "k required" }, { status: 400 });
  await setKv(l, String(b.k), b.v);
  return Response.json({ ok: true });
}
