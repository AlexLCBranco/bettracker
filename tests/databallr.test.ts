// BT-373: which databallr link a pick gets.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameMarks, legMarks, teamIndex, type NbaPlayer, type NbaSchedule } from '@/lib/boxScore';
import { joinPlayers } from '@/lib/databallr';
import { pickLinks } from '@/lib/pickLinks';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2027-01-01';
const schedule: NbaSchedule = { teams: [], games: [['1', DAY, 'PHI', 'MIL', ''], ['2', DAY, 'BOS', 'UTA', ''], ['3', '2026-11-01', 'BOS', 'UTA', '']] };
const index = teamIndex();
const players: NbaPlayer[] = [
  ['1630178', 'Tyrese Maxey', 'PHI'],
  ['1627759', 'Jaylen Brown', 'BOS'],
  ['77', 'Bruce Brown', 'DEN'],
  ['203999', 'Nikola Jokić', 'DEN'],
  ['', 'Jayson Tatum', 'BOS'],
];
const marks = pickLinks({ ...schedule, players }, index, { 'nba|franchise': 'nba|maxey' }, DAY);
const on = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ type: 'solo', betText: selection, gameDate: DAY, legs: [leg({ sport: 'NBA', game: 'Sixers @ Bucks', market: 'Points', selection, ...l })], ...over });
const db = (b: Bet | Bet[]) => gameMarks([], [b].flat(), schedule, index, undefined, marks).filter((m) => m.mark === 'DB');
const url = (b: Bet | Bet[]) => db(b).map((m) => m.url);
const TOOL = 'https://databallr.com/last-games';
const MAXEY = `${TOOL}/1630178/tyrese-maxey`;
const LIVE = `https://databallr.com/live/${DAY}`;

describe('the link of a pick', () => {
  it('is a player’s last games, by his own id, however he is named', () => {
    for (const s of ['Maxey 25+ pts', 'Tyrese Maxey over 24.5', 'Franchise 25 pts', 'T Maxey 6 ast']) expect(url(on(s)), s).toEqual([MAXEY]);
    expect(db(on('Maxey 25+ pts'))[0]).toMatchObject({ site: 'databallr', title: "See Tyrese Maxey's last games on databallr" });
    expect(url(on('Jokic 10 ast'))).toEqual([`${TOOL}/203999/nikola-jokic`]);
  });
  it('with a surname of two players is the one in the game, and never on an old game', () => {
    const brown = (date: string) => on('Brown 20 pts', { gameDate: date }, { game: 'Celtics @ Jazz' });
    expect(url(brown(DAY))).toEqual([`${TOOL}/1627759/jaylen-brown`]);
    expect(url(brown('2026-11-01'))).toEqual([TOOL]);
  });
  it('opens the tool, and says so, when the player or his id is not known', () => {
    for (const s of ['Nobody 20 pts', 'Tatum 25 pts']) expect(db(on(s))[0], s).toMatchObject({ url: TOOL, title: 'Open Last Games on databallr: pick the player there' });
  });
  it('is the live page of the day on a live bet, a team’s too', () => {
    expect(url(on('Maxey 25+ pts', { situation: 'live' }))).toEqual([LIVE]);
    expect(url(on('Sixers ML', { situation: 'live' }, { market: 'Moneyline' }))).toEqual([LIVE]);
  });
  it('is none on a team’s pregame pick, a total, another sport or a game not found', () => {
    expect(db(on('Sixers ML', {}, { market: 'Moneyline' }))).toEqual([]);
    expect(db(on('over 220.5', {}, { market: 'Total points' }))).toEqual([]);
    expect(db(on('Maxey 25+ pts', {}, { game: 'Sixers @ Spurs' }))).toEqual([]);
    for (const situation of ['pregame', 'live'] as const) expect(db(on('Salah 1+ goals', { situation }, { sport: 'Football', game: 'Liverpool vs Chelsea' }))).toEqual([]);
  });
});

it('a row with picks on several players of a game has none of its own: each leg has his', () => {
  const two = on('', { type: 'combination', legs: [leg({ sport: 'NBA', game: 'Sixers @ Bucks', market: 'Points', selection: 'Maxey 25+' }), leg({ sport: 'NBA', game: 'Sixers @ Bucks', market: 'Assists', selection: 'Jokic 10 ast' })] });
  expect(db(two)).toEqual([]);
  expect(two.legs.map((l) => legMarks(l, two, schedule, index, undefined, marks).map((m) => m.mark).slice(0, 2))).toEqual([['BOARD', 'DB'], ['BOARD', 'DB']]);
  expect(url([on('Maxey 25+ pts'), on('Maxey 6 ast')])).toEqual([MAXEY]);
});

describe('the players', () => {
  afterEach(() => void vi.unstubAllEnvs());
  it('are the rosters with the NBA’s ids, whatever the accents, and the ones on no roster', () => {
    expect(joinPlayers({ 203999: ['Nikola Jokić', 'N. Jokić'], 1: ['Jaren Jackson Jr.'], 5: ['Gone Guy'] }, [{ name: 'Nikola Jokic', team: 'DEN' }, { name: 'Jaren Jackson Jr', team: 'UTA' }, { name: 'Hurt Star', team: 'BOS' }])).toEqual([
      ['203999', 'Nikola Jokic', 'DEN'],
      ['1', 'Jaren Jackson Jr', 'UTA'],
      ['', 'Hurt Star', 'BOS'],
      ['5', 'Gone Guy', ''],
    ]);
  });
  it('come with the schedule', async () => {
    vi.stubEnv('NBA_SCHEDULE_FILE', 'tests/fixtures/nba-schedule.json');
    vi.stubEnv('PLAYERS_FILE', 'tests/fixtures/players.json');
    vi.stubEnv('NBA_PLAYERS_FILE', 'tests/fixtures/nba-player-ids.json');
    const { GET } = await import('@/app/api/nba-schedule/route');
    const s = (await (await GET()).json()) as NbaSchedule;
    expect(s.games.length).toBeGreaterThan(0);
    expect(s.players).toContainEqual(['203999', 'Nikola Jokic', 'DEN']);
  });
});
