import { NextResponse } from 'next/server';

/**
 * PostPilot uses no Server Actions, so any request carrying a Next-Action header
 * is a scanner probe. Rejecting it here stops the "Server Reference ID did not
 * match the expected format" errors from filling the logs.
 */
export function middleware(request) {
  if (request.headers.has('next-action')) {
    return new NextResponse(null, { status: 400 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
