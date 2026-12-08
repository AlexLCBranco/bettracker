// BT-80: the whole app is served under this path (Next `basePath` in next.config.ts), so it can sit behind
// gauntlet-home.vercel.app/bets. next/link, next/navigation and the proxy's `nextUrl.pathname` work without the
// prefix; a plain `fetch` or `window.location` does not, and goes through these.
export const BASE_PATH = '/bets';

/** An app path ("/", "/pp", "/api/bets?x=1") as the browser must ask for it. */
export function withBase(path: string): string {
  if (path === '/' || path === '') return BASE_PATH;
  if (path.startsWith('/?') || path.startsWith('/#')) return `${BASE_PATH}${path.slice(1)}`;
  return `${BASE_PATH}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** The app path of a browser pathname ("/bets/pp" → "/pp", "/bets" → "/"); a path outside the app is returned as is. */
export function stripBase(pathname: string): string {
  if (pathname === BASE_PATH) return '/';
  return pathname.startsWith(`${BASE_PATH}/`) ? pathname.slice(BASE_PATH.length) : pathname;
}
