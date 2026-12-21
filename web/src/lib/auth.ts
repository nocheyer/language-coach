import { NextRequest } from "next/server";

// Each learner has their own login. The browser gets a signed httpOnly cookie naming the learner and their session
// version; the tools on your computer use `Authorization: Bearer $COACH_API_KEY` plus `?learner=<id>`. Passwords are
// PBKDF2-SHA256 hashes in `learners`. Web Crypto throughout so the same code runs in the proxy.
//
// Ending sessions: learners.session_version is inside every token. Changing the password or running
// `npm run logout-everywhere -- <id>` bumps it, and every older token stops working. The proxy only checks the
// signature and expiry (no database call per page view); the version is checked against the database by
// currentLearner() (pages) and apiLearner() (API routes) in lib/learner.ts, which load the learner row anyway.

export const SESSION_COOKIE = "coach_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;
/** Minimum length for any new password (create-learner, password reset, password change). */
export const PASSWORD_MIN = 12;
const ID_RE = /^[a-z][a-z0-9_-]{1,30}$/;
const enc = new TextEncoder();

async function hmacHex(message: string): Promise<string> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET not set");
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** `<learner>.<sessionVersion>.<expiresMs>.<hmac>`: id and version are inside the signed payload, so they can't be edited. */
export async function createSessionToken(learner: string, version: number) {
  const payload = `${learner}.${version}.${Date.now() + SESSION_MAX_AGE_S * 1000}`;
  return `${payload}.${await hmacHex(payload)}`;
}

export type SessionClaim = { id: string; version: number };

/** Who a correctly signed, unexpired token names. Signature and expiry only: callers that read learner data must also
 *  compare `version` with learners.session_version (lib/learner.ts does). */
export async function verifySessionToken(token: string | undefined): Promise<SessionClaim | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [learner, version, exp, sig] = parts;
  if (!ID_RE.test(learner) || !/^\d{1,9}$/.test(version) || !(Number(exp) > Date.now())) return null;
  return safeEqual(sig, await hmacHex(`${learner}.${version}.${exp}`)) ? { id: learner, version: Number(version) } : null;
}

function b64(buf: ArrayBuffer | Uint8Array) {
  return btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))));
}
function unb64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
}

/** `pbkdf2$<iterations>$<saltB64>$<hashB64>` */
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const it = 210000;
  return `pbkdf2$${it}$${b64(salt)}$${b64(await pbkdf2(password, salt, it))}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, it, salt, hash] = stored.split("$");
  if (alg !== "pbkdf2" || !it || !salt || !hash) return false;
  return safeEqual(b64(await pbkdf2(password, unb64(salt), Number(it))), hash);
}

/** Who a request claims to act for: a session cookie (with its version, still to be checked against the database by
 *  apiLearner), or the tools' bearer key plus ?learner= (version null: the key itself is the credential). */
export async function requestClaim(req: NextRequest): Promise<{ id: string; version: number | null } | null> {
  const auth = req.headers.get("authorization");
  const key = process.env.COACH_API_KEY;
  if (auth?.startsWith("Bearer ")) {
    if (!key || !safeEqual(auth.slice(7), key)) return null;
    const l = req.nextUrl.searchParams.get("learner") ?? "";
    return ID_RE.test(l) ? { id: l, version: null } : null;
  }
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

/** The tools' routes (/api/sync/*): bearer key only (a browser session can't call them). Returns the ?learner= id. */
export async function toolsLearner(req: NextRequest): Promise<string | null> {
  if (!req.headers.get("authorization")?.startsWith("Bearer ")) return null;
  return (await requestClaim(req))?.id ?? null;
}
