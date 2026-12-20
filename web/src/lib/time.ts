import { cookies } from "next/headers";

/** Used until the phone reports its timezone (the app sets a tz cookie). Set DEFAULT_TZ to yours, e.g. Europe/Berlin. */
export const DEFAULT_TZ = validTz(process.env.DEFAULT_TZ) ?? "UTC";

function validTz(tz: string | undefined) {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

/** The viewer's timezone (set by the client in a cookie), so "today" follows the learner when they travel. */
export async function viewerTz() {
  try {
    const c = await cookies();
    const tz = c.get("tz")?.value;
    if (tz) {
      new Intl.DateTimeFormat("en-CA", { timeZone: tz });
      return tz;
    }
  } catch {}
  return DEFAULT_TZ;
}

export function dateIn(tz: string, d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function programWeek(today: string, start: string) {
  const ms = new Date(today + "T12:00:00Z").getTime() - new Date(start + "T12:00:00Z").getTime();
  return Math.max(1, Math.floor(ms / 86400000 / 7) + 1);
}

type HasCookies = { cookies: { get(name: string): { value: string } | undefined } };

/** The timezone for an API request, from the tz cookie the app sets. */
export function tzForRequest(req: HasCookies) {
  const raw = req.cookies.get("tz")?.value;
  let tz: string | undefined;
  try {
    tz = raw ? decodeURIComponent(raw) : undefined;
  } catch {}
  return validTz(tz) ?? DEFAULT_TZ;
}

/** "Today" for an API request, from the tz cookie the app sets. */
export function todayForRequest(req: HasCookies) {
  return dateIn(tzForRequest(req));
}
