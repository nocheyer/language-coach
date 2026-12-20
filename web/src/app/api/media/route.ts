import { NextRequest } from "next/server";
import { unauthorized } from "@/lib/auth";
import { apiLearner } from "@/lib/learner";
import { getPrivate, ownsPath } from "@/lib/media";

// GET ?p=<pathname>: streams a private file to its owner, with byte ranges so audio can seek.
export async function GET(req: NextRequest) {
  const l = await apiLearner(req);
  if (!l) return unauthorized();
  const p = req.nextUrl.searchParams.get("p") ?? "";
  if (!ownsPath(l.id, p)) return new Response("not found", { status: 404 });
  const range = req.headers.get("range");
  const r = await getPrivate(p, range).catch(() => null);
  if (!r || !r.stream) return new Response("not found", { status: 404 });
  const h = new Headers({
    "Content-Type": r.blob.contentType ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  });
  for (const k of ["content-length", "content-range", "etag"]) {
    const v = r.headers.get(k);
    if (v) h.set(k, v);
  }
  return new Response(r.stream, { status: r.headers.get("content-range") ? 206 : 200, headers: h });
}
