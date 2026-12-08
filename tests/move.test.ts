import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOVE_SCRIPT, NEW_ORIGIN, OLD_HOST } from '../src/lib/move';
import nextConfig from '../next.config';

/** Runs the script the page runs, on a made-up address; the address it went to, or null when it stayed. */
function run(url: string): string | null {
  const u = new URL(url);
  let to: string | null = null;
  const location = { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: (t: string) => void (to = t) };
  new Function('location', MOVE_SCRIPT)(location);
  return to;
}

describe('BT-83: the old address sends the browser to gauntlet-home.vercel.app/bets', () => {
  it('names the two addresses', () => {
    expect(OLD_HOST).toBe('bettracker-mocha.vercel.app');
    expect(NEW_ORIGIN).toBe('https://gauntlet-home.vercel.app');
  });

  it('every old link lands on the same place: a day, a tab, /pp, /bankroll, the login', () => {
    const old = `https://${OLD_HOST}`;
    expect(run(`${old}/bets`)).toBe(`${NEW_ORIGIN}/bets`);
    expect(run(`${old}/bets?tab=settle`)).toBe(`${NEW_ORIGIN}/bets?tab=settle`);
    expect(run(`${old}/bets?day=2026-11-24#top`)).toBe(`${NEW_ORIGIN}/bets?day=2026-11-24#top`);
    expect(run(`${old}/bets/pp`)).toBe(`${NEW_ORIGIN}/bets/pp`);
    expect(run(`${old}/bets/bankroll`)).toBe(`${NEW_ORIGIN}/bets/bankroll`);
    expect(run(`${old}/bets/login?next=%2Fpp`)).toBe(`${NEW_ORIGIN}/bets/login?next=%2Fpp`);
  });

  it('a link from before /bets gets the prefix, and never a path outside the app', () => {
    const old = `https://${OLD_HOST}`;
    expect(run(`${old}/`)).toBe(`${NEW_ORIGIN}/bets`);
    expect(run(`${old}/pp?x=1`)).toBe(`${NEW_ORIGIN}/bets/pp?x=1`);
    expect(run(`${old}/betsy`)).toBe(`${NEW_ORIGIN}/bets/betsy`);
  });

  it('stays put everywhere else: the new address, a preview, localhost', () => {
    expect(run(`${NEW_ORIGIN}/bets/pp`)).toBeNull();
    expect(run('https://bettracker-git-some-branch.vercel.app/bets')).toBeNull();
    expect(run('http://localhost:3000/bets')).toBeNull();
  });

  it('the server never redirects by host (gauntlet fetches the pages from the old address: that would loop)', async () => {
    const redirects = await nextConfig.redirects!();
    for (const r of redirects) {
      expect(r.destination.startsWith('/')).toBe(true);
      expect('has' in r ? r.has : undefined).toBeUndefined();
    }
    expect(readFileSync('src/proxy.ts', 'utf8')).not.toMatch(/gauntlet-home|bettracker-mocha|move/);
  });
});
