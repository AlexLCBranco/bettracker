import { NextResponse, type NextRequest } from 'next/server';
import { accessMode, safeEqual, sessionToken, SESSION_COOKIE } from './lib/auth';
import { RAMBLE_HEADER, RAMBLE_PATH, rambleKeyOk } from './lib/rambleKey';

const PUBLIC = ['/login', '/api/login', '/version.json'];
/** BT-82: the betkit's files (public/betkit/) are code only, readable without the password; the bets stay behind it. */
const isPublic = (pathname: string) => PUBLIC.includes(pathname) || pathname.startsWith('/betkit/');

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();
  // BT-105: SelfChat's server reads the day's games with its own read-only key; that path takes nothing else
  if (pathname === RAMBLE_PATH || pathname.startsWith(`${RAMBLE_PATH}/`)) {
    if (request.method === 'GET' && rambleKeyOk(request.headers.get(RAMBLE_HEADER), { RAMBLE_KEY: process.env.RAMBLE_KEY, APP_PASSWORD: process.env.APP_PASSWORD })) return NextResponse.next();
    return NextResponse.json({ error: 'Wrong or missing ramble key' }, { status: 401 });
  }
  const mode = accessMode({ APP_PASSWORD: process.env.APP_PASSWORD, NODE_ENV: process.env.NODE_ENV });
  if (mode === 'open') return NextResponse.next();
  if (mode === 'closed') return new NextResponse('BetTracker is locked: set APP_PASSWORD in the Vercel project environment variables.', { status: 503 });
  const cookie = request.cookies.get(SESSION_COOKIE)?.value ?? '';
  if (cookie && safeEqual(cookie, await sessionToken(process.env.APP_PASSWORD!))) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // '/' on its own: under the /bets base path the second pattern compiles to "/bets/<something>", so the Bets page
  // itself (/bets, /bets?tab=…) was served from the prerender cache without the password
  matcher: ['/', '/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
