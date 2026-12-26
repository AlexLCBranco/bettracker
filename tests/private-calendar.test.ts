// BT-243: bettracker is private: every calendar link and copied piece is the private calendarkit's, never the public Hoops Calendar's.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calendarkitMatchupUrl } from '@/lib/boxScore';
import { CALENDARKIT_URL, nbaSlateUrl } from '@/lib/dayLinks';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
/** Its address, its own branch and build names, and the address calendarkit's repo has of its own on Vercel. */
const PUBLIC = /hoops-calendar|hoopscalendar|calendarkit[\w-]*\.vercel\.app|calendarkit\/public-release|dist-public|build:public|CK_PRIVATE_SITE_KEY/i;

describe('the calendar is the private one', () => {
  it('nothing in the app or its scripts names the public site or its build', () => {
    const all = [...files('src'), ...files('scripts'), 'next.config.ts', 'package.json', 'vercel.json'];
    expect(all.length).toBeGreaterThan(100);
    expect(all.filter((f) => PUBLIC.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('the links are under gauntlet-home', () => {
    expect(CALENDARKIT_URL).toBe('https://gauntlet-home.vercel.app/calendar');
    for (const url of [nbaSlateUrl('2026-12-26'), calendarkitMatchupUrl({ id: '1' })]) expect(new URL(url).href).toMatch(/^https:\/\/gauntlet-home\.vercel\.app\/calendar[/?]/);
  });
});
