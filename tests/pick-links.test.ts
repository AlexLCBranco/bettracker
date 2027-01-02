// BT-374 to BT-376: which pick gets a link to DARKO, to BBall Index and to Inpredictable.
import { describe, expect, it } from 'vitest';
import { gameMarks, legMarks, teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { pickLinks } from '@/lib/pickLinks';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const TODAY = '2027-01-02';
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['0022600492', TODAY, 'NYK', 'DEN', ''],
    ['0022600500', '2027-01-04', 'NYK', 'DEN', ''],
    // played last night, and one of today that is over already
    ['0022600489', '2027-01-01', 'PHI', 'MIL', '', '', '113-101'],
    ['0022600490', TODAY, 'BOS', 'UTA', '', '', '110-99'],
    // of last night, with no score in the schedule yet
    ['0022600488', '2027-01-01', 'CHA', 'CLE', ''],
  ],
  players: [['203999', 'Nikola Jokić', 'DEN'], ['1628973', 'Jalen Brunson', 'NYK'], ['1630178', 'Tyrese Maxey', 'PHI'], ['1627759', 'Jaylen Brown', 'BOS']],
};
const index = teamIndex();
const pickMark = pickLinks(schedule, index, {}, TODAY);
const nba = (selection: string, over: Partial<Leg> = {}) => leg({ sport: 'NBA', game: 'Knicks @ Nuggets', market: 'Points', selection, ...over });
const solo = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ type: 'solo', betText: selection, gameDate: TODAY, legs: [nba(selection, l)], ...over });
const combo = (...legs: Leg[]) => bet({ type: 'combination', gameDate: TODAY, legs });
const row = (b: Bet | Bet[], mark: string) => gameMarks([], [b].flat(), schedule, index, undefined, pickMark).filter((m) => m.mark === mark);
const legsOf = (b: Bet, mark: string) => b.legs.map((l) => legMarks(l, b, schedule, index, undefined, pickMark).filter((m) => m.mark === mark).length);
const order = (b: Bet | Bet[]) => gameMarks([], [b].flat(), schedule, index, undefined, pickMark).map((m) => m.mark).slice(5);

describe('DK (BT-374)', () => {
  it('is on a pregame player pick of a game still to play, right after DB', () => {
    expect(row(solo('Jokic 25 pts'), 'DK')).toMatchObject([{ url: 'https://www.darko.app/props', title: 'DARKO: what it expects from Nikola Jokić in his next game. Type his name there.' }]);
    expect(row(solo('Jokic 25 pts', { gameDate: '2027-01-04' }), 'DK')).toHaveLength(1);
    expect(order(solo('Jokic 25 pts')).slice(0, 2)).toEqual(['DB', 'DK']);
  });
  it('says the name as typed when the app is not sure who he is', () => {
    expect(row(solo('Nobody 20 pts'), 'DK')[0]?.title).toContain('from Nobody in');
  });
  it('is never on a live bet, a team’s pick, a played game or another sport', () => {
    expect(row(solo('Jokic 25 pts', { situation: 'live' }), 'DK')).toEqual([]);
    expect(row(solo('Nuggets ML', {}, { market: 'Moneyline' }), 'DK')).toEqual([]);
    expect(row(solo('Maxey 25 pts', { gameDate: '2027-01-01' }, { game: 'Sixers @ Bucks' }), 'DK')).toEqual([]);
    expect(row(solo('Brown 25 pts', {}, { game: 'Celtics @ Jazz' }), 'DK')).toEqual([]);
    expect(row(solo('LaMelo 25 pts', { gameDate: '2027-01-01' }, { game: 'Hornets @ Cavs' }), 'DK')).toEqual([]);
    expect(row(solo('Salah 1+ goals', {}, { sport: 'Football', game: 'Liverpool vs Chelsea' }), 'DK')).toEqual([]);
  });
  it('is on each leg, not on the row, when the picks are on two players', () => {
    const two = combo(nba('Jokic 25 pts'), nba('Brunson 25 pts'));
    expect([row(two, 'DK').length, legsOf(two, 'DK')]).toEqual([0, [1, 1]]);
    expect(row([solo('Jokic 25 pts'), solo('Jokic 10 ast')], 'DK')).toHaveLength(1);
  });
});

describe('BBI (BT-375)', () => {
  const URL = 'https://www.bball-index.com/nba/games/0022600492';
  it('is on a pregame pick of a game still to play, on a player or on a team, by the game’s id', () => {
    expect(row(solo('Jokic 25 pts'), 'BBI')).toMatchObject([{ url: URL }]);
    for (const s of ['Nuggets ML', 'Nuggets -4.5']) expect(row(solo(s, {}, { market: '' }), 'BBI'), s).toMatchObject([{ url: URL }]);
    expect(row(solo('Jokic 25 pts', { gameDate: '2027-01-04' }), 'BBI')[0]?.url).toContain('/0022600500');
  });
  it('stands after DK, else after the game’s own marks', () => {
    expect(order(solo('Jokic 25 pts')).slice(0, 3)).toEqual(['DB', 'DK', 'BBI']);
    expect(order(solo('Nuggets ML')).slice(0, 1)).toEqual(['BBI']);
    expect(order([solo('Nuggets ML'), solo('Jokic 25 pts')]).slice(0, 3)).toEqual(['DB', 'DK', 'BBI']);
  });
  it('is never on a live bet, a played game, one not found or another sport', () => {
    expect(row(solo('Jokic 25 pts', { situation: 'live' }), 'BBI')).toEqual([]);
    expect(row(solo('Nuggets ML', { situation: 'live' }), 'BBI')).toEqual([]);
    expect(row(solo('Sixers ML', { gameDate: '2027-01-01' }, { game: 'Sixers @ Bucks' }), 'BBI')).toEqual([]);
    expect(row(solo('Brown 25 pts', {}, { game: 'Celtics @ Jazz' }), 'BBI')).toEqual([]);
    expect(row(solo('Jokic 25 pts', {}, { game: 'Nuggets @ Spurs' }), 'BBI')).toEqual([]);
    expect(row(solo('Liverpool ML', {}, { sport: 'Football', game: 'Liverpool vs Chelsea' }), 'BBI')).toEqual([]);
  });
  it('with two players is on each leg only; with a team’s pick among them on the row, once', () => {
    const two = combo(nba('Jokic 25 pts'), nba('Brunson 25 pts'));
    expect([row(two, 'BBI').length, legsOf(two, 'BBI')]).toEqual([0, [1, 1]]);
    expect(row(combo(nba('Jokic 25 pts'), nba('Brunson 25 pts'), nba('Nuggets ML', { market: 'Moneyline' })), 'BBI')).toHaveLength(1);
    expect(row([solo('Nuggets ML'), solo('Knicks ML')], 'BBI')).toHaveLength(1);
  });
});

describe('WP (BT-376)', () => {
  const URL = 'https://stats.inpredictable.com/nba/wpBox.php?gid=0022600489';
  const last = (s: string, over: Partial<Bet> = {}) => solo(s, { gameDate: '2027-01-01', ...over }, { game: 'Sixers @ Bucks', market: '' });
  it('is on a pick of a game that is over, on a player or a team, open, settled or live, by the game’s id', () => {
    for (const b of [last('Maxey 25 pts'), last('Sixers ML'), last('Maxey 25 pts', { result: 'won' }), last('Sixers ML', { situation: 'live' })]) expect(row(b, 'WP')).toMatchObject([{ url: URL }]);
    expect(order(last('Maxey 25 pts'))).toEqual(['DB', 'WP']);
    // one of today that is over
    expect(order(solo('Brown 25 pts', {}, { game: 'Celtics @ Jazz' }))).toEqual(['DB', 'WP']);
  });
  it('is never on a game with no final score, one not found or another sport', () => {
    expect(row(solo('Jokic 25 pts'), 'WP')).toEqual([]);
    expect(row(solo('Jokic 25 pts', { situation: 'live' }), 'WP')).toEqual([]);
    expect(row(solo('Hornets ML', { gameDate: '2027-01-01' }, { game: 'Hornets @ Cavs' }), 'WP')).toEqual([]);
    expect(row(solo('Maxey 25 pts', {}, { game: 'Sixers @ Spurs' }), 'WP')).toEqual([]);
    expect(row(solo('Liverpool ML', {}, { sport: 'Football', game: 'Liverpool vs Chelsea' }), 'WP')).toEqual([]);
  });
  it('with two players is on each leg, not on the row', () => {
    const on = (selection: string) => nba(selection, { game: 'Sixers @ Bucks' });
    const two = { ...combo(on('Maxey 25 pts'), on('Jokic 25 pts')), gameDate: '2027-01-01' };
    expect([row(two, 'WP').length, legsOf(two, 'WP')]).toEqual([0, [1, 1]]);
  });
});
