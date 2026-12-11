import { NextResponse } from 'next/server';

// Same default as SESSION_COOKIE_NAME in the API. Set it here too if you change it there.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || 'pp_sid';

/** The API docs are for signed-in users: without a session cookie, go to sign in and come back afterwards. */
export function middleware(req) {
  if (req.cookies.get(SESSION_COOKIE)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/docs/:path*'] };
