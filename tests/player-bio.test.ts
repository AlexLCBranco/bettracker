// BT-318: the head of a player's page: which player of StatMuse Builder's file a page is, and the line under the name.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bioLine, findBio, isPlayersFile, type PlayerBio, type PlayersFile } from '@/lib/playerBio';
import { namesOf } from '@/lib/nicknames';
import type { SameNames } from '@/lib/sameNames';
import { isNbaSport } from '@/lib/nbaBets';

const FILE = 'tests/fixtures/players.json';
const file = JSON.parse(readFileSync(FILE, 'utf8')) as PlayersFile;
const who = (name: string, same: SameNames = {}, players = file.players) => findBio(players, namesOf(`nba|${name}`, same))?.name ?? null;
const line = (name: string, over: Partial<PlayerBio> = {}, today = '2026-12-30') => bioLine({ ...file.players.find((p) => p.name === name)!, ...over }, today, file.season);
const text = (...a: Parameters<typeof line>) => line(...a).map((p) => p.text).join(' · ');

describe('which player a page is', () => {
  it('by his full name, or the part of it only he has', () => {
    expect(who('jalen williams')).toBe('Jalen Williams');
    expect(who('Darius Acuff')).toBe('Darius Acuff Jr.');
    expect(who('acuff')).toBe('Darius Acuff Jr.');
  });
  it('by a nickname, and by a name joined to his', () => {
    expect(who('wemby')).toBe('Victor Wembanyama');
    expect(who('ant')).toBe('Anthony Edwards');
    expect(who('vic', { 'nba|vic': 'nba|victor wembanyama' })).toBe('Victor Wembanyama');
    // the page is of the name joined to: the others are read too
    expect(who('big v', { 'nba|wembanyama': 'nba|big v' })).toBe('Victor Wembanyama');
  });
  it('nobody for a name two share, or one the file does not have', () => {
    for (const n of ['williams', 'edwards', 'james', 'nobody at all']) expect(who(n)).toBeNull();
  });
  it('a nickname is never another player with that name: Luka is not Luka Garza', () => {
    expect(file.players.some((p) => p.name === 'Luka Garza')).toBe(true);
    expect(who('luka')).toBeNull();
    expect(who('garza')).toBe('Luka Garza');
  });
  it('in the NBA only', () => {
    expect(['NBA', 'nba', 'Basketball'].map(isNbaSport)).toEqual([true, true, true]);
    expect(['WNBA', 'Football', 'Tennis', ''].map(isNbaSport)).toEqual([false, false, false, false]);
  });
});

describe('the line under his name', () => {
  it('reads as StatMuse Builder’s, with its links', () => {
    expect(text('Darius Acuff Jr.')).toBe('SAC · 20 · Rookie · Draft 2026, pick 7 · Arkansas 2025-26 · Detroit, MI');
    expect(line('Darius Acuff Jr.').flatMap((p) => p.href ?? [])).toEqual([
      'https://statmuse-builder.vercel.app/?mode=leaders&team=Kings',
      'https://www.basketball-reference.com/draft/NBA_2026.html',
      'https://www.espn.com/mens-college-basketball/team/stats/_/id/8/season/2026',
    ]);
  });
  it('a second round pick from abroad; no draft; several college seasons', () => {
    expect(text('Nikola Jokic')).toBe('DEN · 31 · 12th year · Draft 2014, round 2, pick 41 · No US college · Serbia');
    expect(text('Fred VanVleet')).toBe('HOU · 32 · 11th year · Not drafted · Wichita State 2012-16 · Rockford, IL');
  });
  it('names the team that drafted him when it is another, and links Minnesota by the name that site has', () => {
    const p = line('Darius Acuff Jr.', { team: 'MIN' });
    expect(p.map((x) => x.text)).toContain('Draft 2026, pick 7 (SAC)');
    expect(p[0]!.href).toContain('team=Timberwolves');
  });
  it('his age turns on his birthday', () => {
    const age = (today: string) => line('Darius Acuff Jr.', {}, today).find((p) => p.key === 'age')!;
    expect([age('2026-11-15').text, age('2026-11-16').text]).toEqual(['19', '20']);
    expect(age('2026-11-16').title).toBe('Born November 16, 2006: he is 20.');
  });
  it('leaves out what the file does not have', () => {
    expect(bioLine({ name: 'X', draft: { year: 2020, round: 1, pick: 3 } }, '2026-12-30', '2026-27').map((p) => p.text)).toEqual(['Draft 2020, pick 3', 'No US college']);
  });
});

describe('the file on the server', () => {
  afterEach(() => vi.unstubAllEnvs());
  const read = async (path: string) => {
    vi.resetModules();
    vi.stubEnv('PLAYERS_FILE', path);
    const { GET } = await import('@/app/api/player-bio/route');
    return GET(new Request('http://x/bets/api/player-bio?name=wemby&name=wembanyama'));
  };
  it('answers with the one player', async () => {
    const res = await read(FILE);
    expect(await res.json()).toMatchObject({ player: { name: 'Victor Wembanyama', number: '1' }, season: '2026-27' });
  });
  it('unreadable: no player, never an error, and not kept by the browser', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const path of ['tests/fixtures/not-there.json', 'tests/fixtures/nba-schedule.json']) {
      const res = await read(path);
      expect([res.status, res.headers.get('cache-control'), await res.json()]).toEqual([200, 'no-store', { player: null, season: '' }]);
    }
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
    expect(isPlayersFile({ season: '2026-27', players: [] })).toBe(false);
  });
});
