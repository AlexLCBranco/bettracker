// BT-362: a pick on a team has "Score coming in", on every sport; a player's keeps "Had coming in" and its minutes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { badMarks, markWrong } from '@/lib/badInfo';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { readFacts } from '@/lib/facts';
import { scoreText } from '@/lib/footballScore';
import { formFromBet, formToBet, newForm } from '@/lib/form';
import { hadText } from '@/lib/had';
import { hadPicks, questionsOf, questionText, saidNow, withSaid } from '@/lib/hadCheck';
import { hasMinutes } from '@/lib/minutes';
import { slimBox } from '@/lib/playerBox';
import { onTeam, takesScore } from '@/lib/teamPick';
import type { Bet, BetInput } from '@/lib/types';
import { bet, leg } from './helpers';

const GAME = 'Spurs @ Hornets';
const nba = (selection: string, market = '', game = GAME) => ({ sport: 'NBA', game, market, selection });

describe('which box a pick gets', () => {
  it.each([
    ['', 'Live ML'],
    ['Spurs', 'Live ML'],
    ['Spurs Live ML', ''],
    ['Spurs ML', 'ML'],
    ['Spurs -4.5', 'Spread'],
    ['Hornets +5.5', ''],
    ['Spurs 30 3q pts', 'Team total'],
    ['Spurs over 110.5', 'Points'],
    ['Over 220.5', 'Total points'],
    ['over 110.5 4q', ''],
    ['220.5', 'Game total'],
  ])('a team: %s · %s', (selection, market) => {
    expect(takesScore(nba(selection, market))).toBe(true);
    expect(hasMinutes({ ...nba(selection, market), part: 'more' })).toBe(false);
  });
  it.each([
    ['Maxey 4 4q pts', ''],
    ['Maxey 4 4q pts', 'Points'],
    ['Wembanyama 4 more pts', 'MORE PTS'],
    ['Maxey over 25.5', 'Points'],
    ['over 25.5', 'Maxey points'],
    ['', 'Points'],
    ['', ''],
    ['Spurs 12 more reb', 'Rebounds'],
    ['Maxey +25 pts', 'Points'],
  ])('a player (or not known): %s · %s', (selection, market) => {
    expect(takesScore(nba(selection, market))).toBe(false);
    expect(hasMinutes({ ...nba(selection, market), part: 'more' })).toBe(true);
  });
  it('a team no list knows, by its game; a tennis player is none', () => {
    expect(onTeam({ sport: 'NFL', game: 'Chiefs @ Bills', market: '', selection: 'Chiefs -3' })).toBe(true);
    expect(onTeam({ sport: 'NFL', game: 'Chiefs @ Bills', market: '', selection: 'Kelce 50 yards' })).toBe(false);
    expect(onTeam({ sport: 'Tennis', game: 'Sinner x Alcaraz', market: 'ML', selection: 'Sinner' })).toBe(false);
    expect(takesScore({ sport: 'Football', market: 'Shots', selection: 'Salah 2 SOG' })).toBe(true);
  });
});

describe('the form', () => {
  const form = (had: string, over = {}) => ({ ...newForm({ sport: 'NBA' } as never), type: 'solo' as const, sport: 'NBA', game: GAME, market: 'Live ML', selection: 'Spurs', part: 'more' as const, stake: '10', odds: '2', book: 'B', had, ...over });
  it('takes the score of a team’s pick, away first, and three figures too', () => {
    const made = formToBet(form('101 - 99'));
    expect(made.ok && made.value.legs[0]).toMatchObject({ scoreIn: '101-99' });
    expect(made.ok && made.value.had).toBeNull();
    const wrong = formToBet(form('48-'));
    expect(!wrong.ok && wrong.error).toBe('Score coming in: type it like "48-52", the away team first');
  });
  it('a player’s takes a number only', () => {
    expect(formToBet(form('48-52', { market: 'Points', selection: 'Wembanyama 4 pts' })).ok).toBe(false);
  });
  it('a bet saved with a number keeps it', () => {
    const old = bet({ part: 'more', had: 33, betText: '', legs: [leg({ ...nba('Spurs', 'Live ML') })] });
    const back = formToBet(formFromBet(old));
    expect(back.ok && back.value.had).toBe(33);
  });
});

it('the row says it, with the final score only where it can be that', () => {
  const on = { ...nba('Spurs', 'Live ML'), part: 'more' as const, scoreIn: '48-52', actual: '' };
  expect(hadText(on)).toBe('was 48-52');
  expect(hadText({ ...on, actual: '111-112' })).toBe('was 48-52 → 111-112');
  expect(scoreText({ ...on, part: '3q', actual: '28-30' })).toBe('was 48-52');
  expect(hadText({ ...on, scoreIn: null, actual: '111-112' })).toBe('');
});

describe('the check against the box score', () => {
  const [ID, DAY] = ['0022600010', '2026-12-25'];
  const schedule: NbaSchedule = { teams: [], games: [[ID, DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`]] };
  const raw = JSON.parse(readFileSync(`tests/fixtures/box-scores/${ID}.json`, 'utf8'));
  raw.header.competitions[0].status = { type: { completed: false, state: 'in', name: 'STATUS_END_PERIOD' }, period: 3 };
  const box = slimBox(raw, true)!;
  const check = (b: Bet, use: boolean[] = []) => {
    const said = saidNow(hadPicks([b as BetInput as Bet], [], { schedule, teams: teamIndex(), notes: [] }, Date.parse(`${DAY}T20:00:00Z`)), [b], { [ID]: box });
    return { asked: questionsOf(said).map(questionText), bet: withSaid([b], said, use)[0]! };
  };
  const live = (scoreIn: string, game = 'Spurs @ Knicks') => bet({ betText: '', situation: 'live', gameDate: DAY, placedDate: DAY, part: '4q', legs: [leg({ ...nba('Spurs', 'Live ML', game), scoreIn })] });
  const truth = check(live('1-2')).bet.legs[0]!.scoreIn!;

  it('asks when the score is another one, keeps both, and marks the bet', () => {
    // the real score after three quarters
    expect(truth).toBe('68-61');
    const { asked, bet: b } = check(live('1-2', ''));
    expect(asked).toEqual([`You typed 1-2 · box score says ${truth}`]);
    expect(readFacts(b.legs[0]!.facts)).toEqual({ score: { typed: '1-2', box: truth, at: 3 } });
    expect(badMarks([b])).toEqual(['Wrong info']);
    expect(hadText({ ...b.legs[0]!, part: '4q' })).toBe(`was ${truth} (thought 1-2)`);
    const off = markWrong(b, () => true, null)!;
    expect(off.legs![0]).toMatchObject({ scoreIn: '1-2', facts: {} });
    expect(badMarks([{ ...b, ...off } as Bet])).toEqual([]);
  });
  it('says nothing when they agree', () => {
    const { asked, bet: b } = check(live(truth));
    expect(asked).toEqual([]);
    expect(badMarks([b])).toEqual([]);
  });
});
