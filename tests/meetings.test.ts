// BT-326: which meeting of the season a game is, the two teams' other ones, and the bets on them.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import type { NbaSchedule } from '@/lib/boxScore';
import { gameBets, meetingBets } from '@/lib/gameBets';
import { betOn, meetingsOf } from '@/lib/meetings';
import type { Bet } from '@/lib/types';

const g = (id: string, date: string, away: string, home: string, score?: string, start = `${date}T23:30:00Z`): NbaSchedule['games'][number] => (score ? [id, date, away, home, start, '', score] : [id, date, away, home, start]);
const schedule: NbaSchedule = {
  teams: [],
  games: [
    // not in date order, as the feed can be
    g('0022600900', '2027-03-02', 'IND', 'LAC'),
    g('0022600300', '2026-12-29', 'IND', 'LAC'),
    // 22:30 in the west: 00:30 or later in Brazil, still that night's
    g('0022600100', '2026-11-20', 'LAC', 'IND', '110-118', '2026-11-21T03:30:00Z'),
    g('0022600200', '2026-12-12', 'LAC', 'IND', '99-101'),
    g('0022600250', '2026-12-14', 'IND', 'LAL', '99-101'),
    // preseason and the Cup's final are no meetings
    g('0012600010', '2026-10-10', 'IND', 'LAC', '80-81'),
    g('0062600001', '2026-12-16', 'IND', 'LAC', '80-81'),
  ],
};
const on = (gameDate: string, game: string, over: Partial<Bet> = {}) => bet({ gameDate, placedDate: gameDate, betText: '', legs: [leg({ game, sport: 'NBA', selection: `${game} ${gameDate}` })], ...over });

describe('BT-326: the meetings of a season', () => {
  const m = meetingsOf(schedule, '0022600300')!;
  it('this game’s number, the earlier ones newest first, the later ones', () => {
    expect([m.n, m.of]).toEqual([3, 4]);
    expect(m.earlier.map((x) => [x.day, x.away, x.home, x.score])).toEqual([['2026-12-12', 'LAC', 'IND', '99-101'], ['2026-11-20', 'LAC', 'IND', '110-118']]);
    expect(m.later.map((x) => [x.day, x.score])).toEqual([['2027-03-02', '']]);
    expect(meetingsOf(schedule, '0022600250')).toMatchObject({ n: 1, of: 1, earlier: [], later: [] });
  });
  it('none for preseason, the Cup’s final, or a game that is gone', () => {
    for (const id of ['0012600010', '0062600001', '0022609999']) expect(meetingsOf(schedule, id)).toBeNull();
  });

  it('a bet is on a meeting by its teams and day, however typed, in any money', () => {
    const typed = [on('2026-12-12', 'Clippers @ Pacers'), on('2026-12-12', 'indiana vs clips', { money: 'hypothetical' }), on('2026-12-12', 'IND vs LAC')];
    const others = [on('2026-12-14', 'Pacers @ Lakers'), on('2026-12-13', 'Clippers @ Pacers'), on('2026-12-12', 'Pacers @ Lakers')];
    const x = m.earlier[0]!;
    expect(meetingBets([...typed, ...others], x.day, x.key).map((b) => b.key).sort()).toEqual(typed.map((b) => `bet:${b.id}`).sort());
    for (const b of typed) expect([...betOn(m.earlier, [b])]).toEqual([x.key]);
    expect(betOn(m.earlier, others).size).toBe(0);
    // the "1 bet" chip's own list stays by the game's text
    expect(gameBets(typed, '2026-12-12', 'clippers vs pacers')).toHaveLength(1);
  });

  it('a ladder is its rung on that game, a combination has that game’s leg first', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    const one = on('2026-12-10', 'Celtics @ Knicks', { rolloverId: 'l', ladder, result: 'won', createdAt: '2026-12-10T12:00:00.000Z' });
    const two = on('2026-12-12', '', { rolloverId: 'l', ladder, type: 'combination', createdAt: '2026-12-12T12:00:00.000Z', legs: [leg({ game: 'Celtics @ Heat', selection: 'Celtics', sport: 'NBA' }), leg({ game: 'LAC @ IND', selection: 'Pacers', sport: 'NBA' })] });
    const x = m.earlier[0]!;
    expect(meetingBets([one, two], x.day, x.key)).toMatchObject([{ key: `bet:${two.id}`, tag: 'Ladder rung 2', legs: [{ text: 'Pacers', here: true }, { text: 'Celtics', here: false }] }]);
  });
});
