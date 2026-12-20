import { del, get, put } from "@vercel/blob";

// All audio (episodes, voice memos, card audio) lives in the PRIVATE Blob store under "<learner>/...". Nothing is
// reachable by URL; the browser plays it through /api/media, which checks the logged-in learner owns the path.

function token() {
  const t = process.env.BLOB_READ_WRITE_TOKEN;
  if (!t) throw new Error("BLOB_READ_WRITE_TOKEN not set");
  return t;
}

export async function putPrivate(pathname: string, body: Buffer | Blob | ArrayBuffer, contentType: string) {
  const b = await put(pathname, body as Buffer, { access: "private", token: token(), contentType, addRandomSuffix: true });
  return b.pathname;
}

export async function getPrivate(pathname: string, range?: string | null) {
  return get(pathname, { access: "private", token: token(), ...(range ? { headers: { range }, useCache: false } : {}) });
}

export async function deletePrivate(pathname: string) {
  await del(pathname, { token: token() });
}

/** What the browser uses to play a stored file. */
export function mediaUrl(pathname: string | null | undefined) {
  if (!pathname) return null;
  return `/api/media?p=${encodeURIComponent(pathname)}`;
}

export function ownsPath(learner: string, pathname: string) {
  return pathname.startsWith(`${learner}/`) && !pathname.includes("..");
}
