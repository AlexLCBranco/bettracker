// BT-277: a game after midnight is the night before's: the Game date of a form, the "Tonight" panel and "Fix old bets".
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { railGames } from '@/lib/dayRail';
import { lateBets, movedMarks, nightOf, nightText, onTheirNights } from '@/lib/gameNight';
import { slateMatches } from '@/lib/mySlate';
import { appDay } from '@/lib/ramble';
import { watchKey } from '@/lib/watched';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const TODAY = '2026-12-27';
// 26 Dec in the US: Grizzlies @ Clippers at 00:30 of the 27th in Brazil; on the 27th, Lakers @ Kings at 22:00
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', '2026-12-26', 'MEM', 'LAC', '2026-12-27T03:30:00Z'],
    ['2', '2026-12-26', 'BOS', 'NYK', '2026-12-27T00:00:00Z'],
    ['3', '2026-12-27', 'LAL', 'SAC', '2026-12-28T01:00:00Z'],
    ['4', '2026-12-28', 'DEN', 'UTA', ''],
  ],
};
const teams = teamIndex();
const nba = { schedule, teams };
const on = (game: string, sport = 'Basketball') => ({ game, sport });
const LATE = 'Grizzlies @ Clippers';
const saved = (gameDate: string, games = [LATE], over: Partial<Bet> = {}) => bet({ placedDate: gameDate, gameDate, legs: games.map((game) => leg({ game, sport: 'Basketball' })), ...over });

describe('BT-277: the day of a game', () => {
  it('ends at 05:00', () => {
    const day = (time: string) => appDay(Date.parse(`2026-12-27T${time}:00-03:00`));
    expect([day('00:30'), day('04:59'), day('05:00')]).toEqual(['2026-12-26', '2026-12-26', '2026-12-27']);
  });

  it('the Game date is the night of the schedule’s game, from either day', () => {
    for (const near of ['2026-12-26', '2026-12-27']) expect(nightOf([on(LATE)], near, nba)).toEqual({ day: '2026-12-26', start: '2026-12-27T03:30:00Z' });
    expect(nightText(nightOf([on(LATE)], TODAY, nba), TODAY)).toBe('starts 00:30 on 27 Dec, counts as 26 Dec');
    // before midnight there is nothing to explain
    expect(nightText(nightOf([on('Celtics @ Knicks')], TODAY, nba), TODAY)).toBe('');
  });

  it('several games: the last night; none found, or no start known: nothing', () => {
    expect(nightOf([on(LATE), on('Lakers @ Kings')], '2026-12-26', nba)?.day).toBe('2026-12-27');
    expect(nightOf([on(LATE), on('')], TODAY, nba)?.day).toBe('2026-12-26');
    for (const g of [on(''), on('Grizz'), on('Nuggets @ Jazz'), on('Santos x Bahia', 'Football')]) expect(nightOf([g], TODAY, nba)).toBeNull();
  });

  it('football goes by the starred matches, both teams of it', () => {
    const team = (name: string) => ({ name, short: name, abbr: name.slice(0, 3) });
    const snapshot = { teams: { a: team('Tigres'), b: team('Pumas'), c: team('Toluca') }, matches: [{ id: 'm', t: '2026-12-27T04:00:00Z', h: 'a', a: 'b' }] };
    const matches = slateMatches(snapshot, ['m'], '2026-12-26');
    const found = nightOf([on('Tigres x Pumas', 'Football')], TODAY, { ...nba, matches });
    expect(nightText(found, TODAY)).toBe('starts 01:00 on 27 Dec, counts as 26 Dec');
    expect(nightOf([on('Tigres x Toluca', 'Football')], TODAY, { ...nba, matches })).toBeNull();
  });
});

describe('BT-277: bets saved a day late', () => {
  it('are the ones on the calendar day of a game after midnight', () => {
    const late = saved(TODAY);
    const all = [late, saved('2026-12-26'), saved(TODAY, ['Lakers @ Kings']), saved('2026-12-28'), saved(TODAY, [LATE, 'Lakers @ Kings']), saved(TODAY, [LATE, 'Who @ Knows']), saved(TODAY, [''])];
    expect(lateBets(all, schedule, teams)).toEqual([{ bet: late, night: { day: '2026-12-26', start: '2026-12-27T03:30:00Z' } }]);
  });

  it('are on their night in the panel, and not on the next day', () => {
    const bets = onTheirNights([saved(TODAY), saved(TODAY, ['Lakers @ Kings'])], schedule, teams);
    const list = (day: string) => railGames(day, bets, schedule, teams).map((g) => [g.name, g.bets]);
    expect(list('2026-12-26')).toEqual([['Celtics @ Knicks', 0], [LATE, 1]]);
    expect(list(TODAY)).toEqual([['Lakers @ Kings', 1]]);
  });

  it('take their "watched" mark and links with them, never over ones that are there', () => {
    const late = lateBets([saved(TODAY)], schedule, teams);
    const [was, now] = [TODAY, '2026-12-26'].map((d) => watchKey(LATE, 'Basketball', d)) as [string, string];
    const link = { game: 'grizzlies @ clippers', date: TODAY, site: 'sofascore', url: 'https://sofascore.com/x' };
    expect(movedMarks(late, { [was]: true }, [link])).toEqual({ watched: { [now]: true }, links: [{ ...link, date: '2026-12-26' }] });
    expect(movedMarks(late, { [was]: true, [now]: false }, [link, { ...link, date: '2026-12-26', url: 'https://sofascore.com/y' }])).toEqual({ watched: {}, links: [] });
  });
});
