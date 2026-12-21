import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

// Pages need a correctly signed, unexpired session cookie. This stays cheap (no database call per page view); the
// pages themselves check the session version against the database through currentLearner() in lib/learner.ts.
export async function proxy(request: NextRequest) {
  const learner = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!learner) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  // Pages only; every API route checks auth itself. The manifest and icons stay public.
  matcher: ["/((?!api|_next/static|_next/image|login|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|ico)).*)"],
};
