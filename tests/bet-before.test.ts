// BT-327: the line under a Game box: his bets on the two teams' earlier meetings of the season.
import { describe, expect, it } from 'vitest';
import { betsBefore } from '@/lib/betBefore';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const g = (id: string, date: string, away: string, home: string): NbaSchedule['games'][number] => [id, date, away, home, `${date}T23:30:00Z`];
const schedule: NbaSchedule = { teams: [], games: [g('0022600100', '2026-11-20', 'LAC', 'IND'), g('0022600200', '2026-12-12', 'LAC', 'IND'), g('0022600300', '2026-12-29', 'IND', 'LAC'), g('0022600301', '2026-12-29', 'MIA', 'CHI'), g('0022600110', '2026-12-01', 'CHI', 'MIA')] };
const teams = teamIndex();
const on = (gameDate: string, selection: string, over: Partial<Bet> = {}) => bet({ gameDate, placedDate: gameDate, betText: '', result: 'won', legs: [leg({ game: 'Clippers @ Pacers', sport: 'NBA', selection })], ...over });
const ask = (bets: Bet[], boxes = [{ key: 'a', game: 'Pacers @ Clippers' }], except: string[] = [], date = '2026-12-29') => betsBefore(boxes, date, schedule, teams, bets, except, {}, '2026-12-29');
const said = (bets: Bet[]) => (ask(bets).get('a') ?? []).map((b) => b.text + b.rest);

describe('BT-327', () => {
  const one = on('2026-12-12', 'Pacers ML');
  it('one, three and five, newest first', () => {
    expect(said([one])).toEqual(['Pacers ML · won · 12 Dec']);
    const old = [on('2026-11-20', 'Clippers ML', { result: 'lost', money: 'hypothetical' }), on('2026-11-20', 'Kawhi 25+')];
    expect(said([...old, one])[0]).toBe('Pacers ML · won · 12 Dec');
    expect(said([...old, one])).toContain('Clippers ML · lost · 20 Nov');
    expect(said([...old, one, on('2026-12-12', 'Over 220'), on('2026-12-12', 'Zubac 10+')])).toHaveLength(5);
    expect(ask([one]).get('a')![0]!.key).toBe(`bet:${one.id}`);
  });
  it('not a bet on this game, on another one, a later meeting, or the bet being edited; none for a game not found', () => {
    expect(ask([on('2026-12-29', 'x'), on('2026-12-12', 'x', { legs: [leg({ game: 'Lakers @ Pacers', sport: 'NBA', selection: 'x' })] })]).size).toBe(0);
    expect(ask([one], undefined, [], '2026-11-20').size).toBe(0);
    expect(ask([one], undefined, [one.id]).size).toBe(0);
    for (const game of ['', 'Pacers', 'Arsenal x Chelsea', 'Lakers @ Celtics']) expect(ask([one], [{ key: 'a', game }]).size).toBe(0);
  });
  it('a game two boxes hold is said under the first, another one under its own', () => {
    const heat = on('2026-12-01', 'Heat ML', { legs: [leg({ game: 'Bulls @ Heat', sport: 'NBA', selection: 'Heat ML' })] });
    const m = ask([one, heat], [{ key: 'leg0', game: 'Pacers @ Clippers' }, { key: 'leg1', game: 'IND vs LAC' }, { key: 'leg2', game: 'Heat @ Bulls' }]);
    expect([...m].map(([k, l]) => [k, l.map((b) => b.text)])).toEqual([['leg0', ['Pacers ML']], ['leg2', ['Heat ML']]]);
  });
  it('of a combination, its pick on this game only; a dutch is one', () => {
    const combo = on('2026-12-12', '', { type: 'combination', legs: [leg({ game: 'Bulls @ Heat', sport: 'NBA', selection: 'Heat ML' }), leg({ game: 'LAC @ IND', sport: 'NBA', selection: 'Pacers ML' })] });
    expect(said([combo])).toEqual(['Pacers ML · won · 12 Dec']);
    const dutch = [on('2026-12-12', 'Pacers ML', { dutchId: 'd' }), on('2026-12-12', 'Clippers ML', { dutchId: 'd', result: 'lost' })];
    expect(ask(dutch).get('a')).toMatchObject([{ key: 'dutch:d', text: 'Pacers ML / Clippers ML' }]);
  });
});
