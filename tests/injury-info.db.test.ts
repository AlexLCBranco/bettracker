// BT-289: the INJURY label says who and when he left: what is kept, what the chip says, and the time from the substitutions.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { planActuals } from '@/lib/actuals';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { toDutchNotes } from '@/lib/dutchNotes';
import { editPatch, formFromBet, formToBet } from '@/lib/form';
import { injuryTally } from '@/lib/injury';
import { chipDetail, cleanInjury, injuryWords } from '@/lib/injuryInfo';
import { leftAt, slimBox, type BoxScores } from '@/lib/playerBox';
import { namesOf } from '@/lib/nicknames';
import { playersOn } from '@/lib/results';
import { gameClock } from '@/lib/stints';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-injury-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'i.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const DAY = '2026-12-25';
const [SPURS, CELTICS] = ['0022600010', '0022600426'];
const raw = (id: string) => JSON.parse(readFileSync(`tests/fixtures/box-scores/${id}.json`, 'utf8'));
const boxes: BoxScores = { [SPURS]: slimBox(raw(SPURS))! };
const all = { who: 'Kuminga', left: 'Q2 4:10', words: 'ankle, did not return' };
const valid = (over: Record<string, unknown>) => {
  const v = validateBet({ ...bet({ label: 'injury' }), ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('what the chip and its hover say', () => {
  it('with all, some and none of the details', () => {
    expect([chipDetail(all), injuryWords(all)]).toEqual(['left Q2 4:10', 'Kuminga · left Q2 4:10 · ankle, did not return']);
    expect(injuryWords({ ...all, box: true })).toBe('Kuminga · left Q2 4:10 (from the box score) · ankle, did not return');
    expect([chipDetail({ who: 'Kuminga' }), injuryWords({ who: 'Kuminga' })]).toEqual(['', 'Kuminga']);
    expect([chipDetail(null), injuryWords(null)]).toEqual(['', '']);
  });
  it('the time is written one way, whatever way it was typed', () => {
    expect(['2q 4:10', '4:10 2Q', 'left in Q2 4:10', 'Q2 4:10', 'halftime', 'Q3'].map((left) => cleanInjury({ left })?.left)).toEqual(['Q2 4:10', 'Q2 4:10', 'Q2 4:10', 'Q2 4:10', 'halftime', 'Q3']);
    expect([cleanInjury({ who: ' ', left: '', box: true }), cleanInjury('x'), cleanInjury(null)]).toEqual([null, null, null]);
    expect(cleanInjury({ who: 'Kuminga', box: true })).toEqual({ who: 'Kuminga' });
  });
});

describe('when he left, by the substitutions', () => {
  it('the last moment on the floor of one who did not come back', () => {
    expect(leftAt(['tyler kolek'], boxes)).toBe('Q2 9:48');
    // out at the end of a quarter: that quarter's end, not the next one's start
    expect(leftAt(['carter bryant'], boxes)).toBe('Q3 0:00');
    expect([gameClock(720, true), gameClock(720)]).toEqual(['Q1 0:00', 'Q2 12:00']);
  });
  it('none for one who came back and was there at the end, for no one, and where the stretches do not add up', () => {
    expect(boxes[SPURS]!.players.find((p) => p.name === 'Victor Wembanyama')!.on!.length).toBeGreaterThan(1);
    expect(leftAt(['victor wembanyama'], boxes)).toBeNull();
    expect(leftAt(['kuminga'], boxes)).toBeNull();
    expect(leftAt(['tyler kolek'], { [SPURS]: { ...boxes[SPURS]!, players: boxes[SPURS]!.players.map(({ on: _on, ...p }) => (void _on, p)) } })).toBeNull();
  });
  it('who and which games come from the bets', () => {
    const schedule: NbaSchedule = { teams: [], games: [[SPURS, DAY, 'SAS', 'NYK', '', '', '93-91'], [CELTICS, DAY, 'POR', 'BOS', '', '', '']] };
    const c = { schedule, teams: teamIndex(), notes: [] };
    const pick = (selection: string, result: 'won' | 'lost', game = 'Spurs @ Knicks') => leg({ sport: 'NBA', game, market: '', selection, result });
    const on = (...legs: ReturnType<typeof pick>[]) => playersOn([bet({ type: legs.length > 1 ? 'combination' : 'solo', betText: '', gameDate: DAY, placedDate: DAY, result: 'lost', legs })], [], c);
    expect(on(pick('Kolek 5 pts', 'lost'))).toEqual({ player: 'Kolek', sport: 'NBA', games: [SPURS] });
    // of two, the one whose pick lost; of two that lost, neither
    expect(on(pick('Kolek 5 pts', 'lost'), pick('Hart 5 pts', 'won')).player).toBe('Kolek');
    expect(on(pick('Kolek 5 pts', 'lost'), pick('Hart 5 pts', 'lost')).player).toBeNull();
    expect(on(pick('Knicks ML', 'lost')).player).toBeNull();
    // a game that is not over has nothing to ask for
    expect(on(pick('Tatum 5 pts', 'lost', 'Blazers @ Celtics')).games).toEqual([]);
    expect(namesOf('NBA|Wemby', {})).toContain('wembanyama');
  });
});

describe('where it is kept', () => {
  it('goes with the label: another label has none, and the label is counted once', () => {
    expect(valid({ labelInjury: all }).labelInjury).toEqual(all);
    expect(valid({ label: 'lost by one', labelInjury: all }).labelInjury).toBeNull();
    const a = bet({ id: 'a', label: 'injury', labelInjury: all, result: 'lost' });
    expect(planActuals([a], { label: 'injury', labelInjury: { who: 'Hart' }, labelFor: ['a'] })).toEqual([{ id: 'a', patch: { labelInjury: { who: 'Hart' } } }]);
    expect(planActuals([a], { label: 'x', labelInjury: all, labelFor: ['a'] })).toEqual([{ id: 'a', patch: { label: 'x', labelInjury: null } }]);
    expect(injuryTally([a]).rows).toEqual(['b:a']);
  });
  it('on a bet, through the form, a file and the CSV', async () => {
    const one = await db.createBet(valid({ labelInjury: { ...all, box: true } }));
    expect((await db.getBet(one.id))!.labelInjury).toEqual({ ...all, box: true });
    const v = formToBet({ ...formFromBet(one), labelInjury: { who: 'Hart', left: '3q 1:00' } });
    if (!v.ok) throw new Error(v.error);
    const edited = await db.updateBet(one, valid({ ...one, ...editPatch(one, v.value) }));
    expect(edited.labelInjury).toEqual({ who: 'Hart', left: 'Q3 1:00' });
    const back = parseImport(JSON.parse(JSON.stringify(buildExport([edited], '0.0.0'))));
    if (!back.ok) throw new Error(back.error);
    expect(back.bets[0]!.input.labelInjury).toEqual({ who: 'Hart', left: 'Q3 1:00' });
    expect(toCSV([edited]).split('\r\n')[1]!.endsWith(',Hart · left Q3 1:00,,')).toBe(true);
    expect((await db.updateBet(edited, valid({ ...edited, labelInjury: null }))).labelInjury).toBeNull();
  });
  it('on a dutch as a whole, and goes when its label changes', async () => {
    await db.patchDutchNote('d1', { label: 'injury', labelInjury: all });
    expect(toDutchNotes(await db.listDutchNotes()).d1!.labelInjury).toEqual(all);
    await db.patchDutchNote('d1', { label: 'lost by one' });
    expect(toDutchNotes(await db.listDutchNotes()).d1!.labelInjury).toBeNull();
  });
});
