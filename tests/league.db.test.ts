// BT-301: a pick's league: typed, or filled in from My Slate when sure; kept wherever a leg is copied; and a mission's condition.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildIndex, suggest } from '@/lib/autocomplete';
import { copyInto, copyLegs } from '@/lib/copyBet';
import { draftLeague, draftToBets, editDutchDraft, newDutchDraft, planDutchEdit, withDraftLeague, withDraftLeagues, type DutchDraft } from '@/lib/dutch';
import { blankLeg, duplicateForm, emptyLeg, formFromBet, formToBet, newForm, nextForm, withType, type BetForm } from '@/lib/form';
import { asLegs, withLeg } from '@/lib/ladderLegs';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { leagueOfGame, nbaLeague, withLeagues } from '@/lib/league';
import { conditionsText, matchesMission, validateMission, type Mission } from '@/lib/missions';
import { slateMatches, type FootballSnapshot } from '@/lib/mySlate';
import { asBetForm, asRows } from '@/lib/nextRung';
import { applyChange, settleAt } from '@/lib/settle';
import { alike } from '@/lib/splitShot';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-league-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'l.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-12-13';
const PL = 'Premier League';
const team = (name: string) => ({ name: `${name} FC`, short: name, abbr: name.slice(0, 3).toUpperCase() });
const snapshot: FootballSnapshot = {
  teams: { 1: team('Arsenal'), 2: team('Chelsea'), 3: team('Lazio'), 4: team('Roma') },
  comps: { 'eng.1': { name: PL } },
  matches: [{ id: 'a', t: `${DAY}T18:00Z`, h: '1', a: '2', c: 'eng.1' }, { id: 'b', t: `${DAY}T19:00Z`, h: '3', a: '4', c: 'xx' }],
};
const matches = slateMatches(snapshot, ['a', 'b'], DAY);
const leagueOf = (game: string, sport: string) => leagueOfGame(game, sport, matches);
const pl = (over: Partial<Bet['legs'][number]> = {}) => leg({ sport: 'Football', game: 'Arsenal x Chelsea', league: PL, ...over });
const valid = (f: BetForm) => {
  const v = formToBet(f, DAY);
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('filled in by itself', () => {
  it('only when both teams are found and the match names its competition', () => {
    expect(leagueOf('Arsenal x Chelsea', 'Football')).toBe(PL);
    expect(leagueOf('chelsea vs ARSENAL FC', 'Futebol')).toBe(PL);
    for (const [game, sport] of [['Arsenal', 'Football'], ['Arsenal x Roma', 'Football'], ['Lazio x Roma', 'Football'], ['Arsenal x Chelsea', ''], ['Arsenal x Chelsea', 'Basketball'], ['', 'Football']]) expect(leagueOf(game!, sport!), game).toBe('');
    expect(leagueOfGame('Arsenal x Chelsea', 'Football', [...matches, { ...matches[0]!, league: 'FA Cup' }])).toBe('');
  });
  it('BT-328: a match nobody starred; one found in two competitions gives none', () => {
    expect(slateMatches(snapshot, [], DAY)).toEqual([]);
    expect(leagueOfGame('Arsenal x Chelsea', 'Football', slateMatches(snapshot, 'all', DAY))).toBe(PL);
    const twice = { ...snapshot, comps: { ...snapshot.comps, fa: { name: 'FA Cup' } }, matches: [...snapshot.matches, { id: 'c', t: '2026-12-14T18:00Z', h: '2', a: '1', c: 'fa' }] };
    expect(leagueOfGame('Arsenal x Chelsea', 'Football', [DAY, '2026-12-14'].flatMap((d) => slateMatches(twice, 'all', d)))).toBe('');
  });
  it('BT-328: "NBA" for a game on its schedule', () => {
    const nba: NbaSchedule = { teams: [], games: [['0022600300', DAY, 'IND', 'LAC'], ['0022600301', DAY, 'MIA', 'CHI']] };
    const of = (game: string, sport = 'NBA', date = DAY) => nbaLeague(game, sport, date, nba, teamIndex());
    for (const game of ['Pacers @ Clippers', 'LAC vs IND', 'Pacers @ Clippers / Heat @ Bulls']) expect(of(game), game).toBe('NBA');
    expect(of('Pacers @ Clippers', '')).toBe('NBA');
    for (const game of ['', 'Pacers', 'Pacers @ Lakers', 'Pacers @ Clippers / Lakers @ Celtics', 'Arsenal x Chelsea']) expect(of(game), game).toBe('');
    expect(of('Pacers @ Clippers', 'NBA', '2027-02-01')).toBe('');
    expect(of('Pacers @ Clippers', 'Football')).toBe('');
  });
  it('in a form: a typed one stays, one emptied by hand too', () => {
    const f = { ...newForm({ book: '', sport: 'Football', situation: 'pregame', type: 'solo' }, DAY), game: 'Arsenal x Chelsea' };
    expect(withLeagues(f, leagueOf).league).toBe(PL);
    expect(withLeagues({ ...f, league: 'FA Cup' }, leagueOf).league).toBe('FA Cup');
    expect(withLeagues({ ...f, league: '' }, leagueOf).league).toBe('');
    const combo: BetForm = { ...f, type: 'combination', legs: [{ ...emptyLeg('Football'), game: 'Arsenal x Chelsea' }, emptyLeg('Football')] };
    const filled = withLeagues(combo, leagueOf);
    expect(filled.legs.map((l) => l.league)).toEqual([PL, undefined]);
    expect(filled.legs.map(blankLeg)).toEqual([false, true]);
    expect(withLeagues(filled, leagueOf)).toBe(filled);
  });
});

describe('kept', () => {
  const solo = bet({ legs: [pl()] });
  const combo = bet({ type: 'combination', odds: 4, betText: 'a + b', legs: [pl({ selection: 'a' }), leg({ selection: 'b' })] });
  const leagues = (legs: { league?: string }[]) => legs.map((l) => l.league);
  it('through the form, a duplicate and a type change; the next bet starts with none', () => {
    expect(leagues(valid(formFromBet(solo)).legs)).toEqual([PL]);
    expect(leagues(valid(formFromBet(combo)).legs)).toEqual([PL, undefined]);
    expect(duplicateForm(combo).legs[0]!.league).toBe(PL);
    expect(nextForm(formFromBet(solo)).league).toBeUndefined();
    const f = formFromBet(solo);
    expect(withType(f, 'combination', '', true).legs[0]!.league).toBe(PL);
    expect(asBetForm(asRows(f)).league).toBe(PL);
  });
  it('when a bet settles, takes a leg, or is copied', () => {
    const step = settleAt([{ kind: 'bet', bet: combo } as never], { cursor: 0, undo: [] }, 'won')!;
    expect(leagues(applyChange(combo, step.changes[0]!).legs)).toEqual([PL, undefined]);
    expect(leagues(asLegs(solo))).toEqual([PL]);
    expect(leagues(withLeg(solo, { selection: 'x', odds: 2, league: 'LaLiga' }).legs)).toEqual([PL, 'LaLiga']);
    expect(leagues(copyLegs({ kind: 'pending', bet: combo }))).toEqual([PL, undefined]);
    const blank = newForm({ book: '', sport: '', situation: 'pregame', type: 'solo' }, DAY);
    expect(copyInto(blank, { kind: 'pending', bet: solo }, blank, blank, '', 10).form.league).toBe(PL);
    expect(alike(solo)).not.toBe(alike({ ...solo, legs: [{ ...solo.legs[0]!, league: 'FA Cup' }] }));
  });
  it('in the database, the backup and the CSV; an edit of it alone is saved', async () => {
    const made = await db.createBet(valid(formFromBet(combo)));
    expect(leagues((await db.getBet(made.id))!.legs)).toEqual([PL, undefined]);
    const edited = await db.updateBet(made, { ...made, legs: made.legs.map((l) => ({ ...l, league: 'FA Cup' })) });
    expect(leagues(edited.legs)).toEqual(['FA Cup', 'FA Cup']);
    const back = parseImport(JSON.parse(JSON.stringify(buildExport([made], '1.0.0'))));
    expect(back.ok && leagues(back.bets[0]!.input.legs)).toEqual([PL, undefined]);
    const [head, row] = toCSV([made]).split('\r\n');
    expect(head!.endsWith(',league,spot')).toBe(true);
    expect(row!.endsWith(`,${PL} | ,`)).toBe(true);
  });
  it('suggests the ones typed before, on bets and on missions', () => {
    const index = buildIndex([solo], [{ league: 'LaLiga', sport: '', createdAt: '2026-12-01T00:00:00Z' }]);
    expect(suggest(index, 'league', 'l').sort()).toEqual(['LaLiga', PL]);
    expect(suggest(index, 'league', 'prem', { sport: 'football' })).toEqual([PL]);
  });
});

describe('a dutch', () => {
  const draft = (games: string[]): DutchDraft => {
    const d = newDutchDraft(games.map((g) => ({ selection: `${g} W`, odds: 3, stake: 10 })), { sport: 'Football', situation: 'pregame' }, DAY);
    return { ...d, games: [...new Set(games)], rows: d.rows.map((r, i) => ({ ...r, legs: r.legs.map((l) => ({ ...l, game: games[i] })) })) };
  };
  const made = (d: DutchDraft) => {
    const v = draftToBets(d, 'X', 'd', DAY);
    if (!v.ok) throw new Error(v.error);
    return v.value;
  };
  const leagues = (d: DutchDraft) => made(d).map((b) => b.legs[0]!.league);
  const two = draft(['Arsenal x Chelsea', 'Lazio x Roma']);
  it('takes each game’s, until one is typed for all of it', () => {
    const filled = withDraftLeagues(two, leagueOf);
    expect(leagues(filled)).toEqual([PL, undefined]);
    expect(draftLeague(filled)).toEqual({ league: '', mixed: true });
    const typed = withDraftLeague(filled, 'Serie A');
    expect(leagues(withDraftLeagues(typed, leagueOf))).toEqual(['Serie A', 'Serie A']);
    expect(draftLeague(typed)).toEqual({ league: 'Serie A', mixed: false });
  });
  it('an edit keeps them, the same on all or not, and a new split takes the one they share', () => {
    for (const d of [withDraftLeagues(two, leagueOf), withDraftLeague(two, PL)]) {
      const bets = made(d).map((v, i) => bet({ ...v, id: `s${i}`, legs: v.legs.map((l) => leg({ league: undefined, ...l })) }));
      const plan = planDutchEdit(editDutchDraft(bets), bets, 'X', 'd', DAY);
      expect(plan.ok && plan.plan.updates.map((u) => u.patch.legs[0]!.league)).toEqual(leagues(d));
    }
    const all = made(withDraftLeague(two, PL)).map((v, i) => bet({ ...v, id: `s${i}`, legs: v.legs.map((l) => leg(l)) }));
    const e = editDutchDraft(all);
    const more = planDutchEdit({ ...e, rows: [...e.rows, { ...e.rows[0]!, betId: undefined }] }, all, 'X', 'd', DAY);
    expect(more.ok && more.plan.creates[0]!.legs[0]!.league).toBe(PL);
  });
});

describe('a mission', () => {
  const v = validateMission({ book: 'Bet365', task: 't', target: 50, league: ' premier  league ', startDate: '2026-11-01', endDate: '2026-12-31', rewardAmount: 5 });
  const m = (v.ok && v.value) as Mission;
  it('counts a bet whose every leg is in the league', () => {
    expect(matchesMission(m, bet({ legs: [pl()] }))).toBe(true);
    expect(matchesMission(m, bet({ legs: [leg({ sport: 'Football' })] }))).toBe(false);
    expect(matchesMission(m, bet({ type: 'combination', legs: [pl(), pl()] }))).toBe(true);
    expect(matchesMission(m, bet({ type: 'combination', legs: [pl(), pl({ league: 'LaLiga' })] }))).toBe(false);
    expect(matchesMission(m, bet({ type: 'combination', legs: [] }))).toBe(false);
  });
  it('says it, keeps it, and a deposit mission has none', async () => {
    expect(conditionsText(m)).toBe('premier league');
    expect(await db.getMission((await db.createMission(m)).id)).toMatchObject({ league: 'premier league' });
    const d = validateMission({ ...m, targetKind: 'deposit' });
    expect(d.ok && d.value.league).toBe('');
  });
});
