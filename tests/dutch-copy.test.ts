// BT-198: a logged dutch copied into the Betting Tool as a ladder's rung, and on into the bets it makes.
import { describe, expect, it } from 'vitest';
import { draftToBets, newDutchDraft, type DutchDraft } from '@/lib/dutch';
import { editLine, INITIAL_TOOL, noteToSave, resultOf, setCopiedLegResult, setSplitResult, toolWithDutch, withCopied, type ToolState } from '@/lib/dutchCopy';
import { dutch } from '@/lib/dutching';
import { whyKept } from '@/lib/dropOriginal';
import { dutchOnRung, firstSplitPatch } from '@/lib/ladderDutch';
import { splitCalc } from '@/lib/splits';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const DEFAULTS = { sport: 'NFL', situation: 'pregame', money: 'hypothetical' } as const;
/** What the Betting Tool does with its rows: the splits of `total`, as the draft of the next window. */
function draftOf(s: ToolState, total: number, rungOdds = 0): DutchDraft {
  const calcs = s.rows.map((r) => splitCalc(r, s.shared));
  const n = s.shared?.length ?? 0;
  const odds = calcs.map((c) => (rungOdds ? Math.round(c.odds * rungOdds * 100) / 100 : c.odds));
  const d = dutch(total, odds, 0.01);
  if ('error' in d) throw new Error(d.error);
  const own = calcs.map((c) => (c.combo ? c.legs.slice(0, c.legs.length - n) : c.legs));
  const shared = n ? calcs[0]!.legs.slice(-n) : [];
  const asDraft = (l: { name: string; odds: number | null }) => ({ selection: l.name, odds: l.odds });
  const draft = newDutchDraft(calcs.map((c, i) => ({ selection: c.legs.map((l) => l.name).join(' + '), odds: odds[i]!, stake: d.stakes[i]!, legs: own[i]!.map(asDraft) })), DEFAULTS, '2026-12-24', shared.map(asDraft));
  return withCopied(draft, s.copied!, s.rows.map((r, i) => ({ split: r.split, legs: own[i]! })), shared, !!rungOdds);
}
const made = (d: DutchDraft) => {
  const v = draftToBets(d, 'Last', 'new', '2026-12-24');
  if (!v.ok) throw new Error(v.error);
  return v.value;
};
const copy = (bets: Bet[], note?: Parameters<typeof toolWithDutch>[2]) => toolWithDutch(INITIAL_TOOL, { dutch: 'd1', bets, name: 'Jokic or Murray' }, note, 'lad');

const settled = dutchBets('d1', [
  { stake: 60, odds: 2, result: 'won', book: 'Pinnacle', label: 'easy', labelWhy: 'by ten', placedDate: '2026-12-20', gameDate: '2026-12-21', situation: 'live', tvGame: true, part: '4q', had: 26, legs: [leg({ sport: 'NBA', game: 'Nuggets vs Suns', market: 'Points', selection: 'Jokic 4 pts', odds: 2, result: 'won', actual: '9', part: '4q', had: 26 })] },
  { stake: 40, odds: 3, result: 'lost', book: 'Betano', placedDate: '2026-12-20', gameDate: '2026-12-21', legs: [leg({ sport: 'NBA', game: 'Lakers vs Heat', market: 'Assists', selection: 'Murray 8 ast', odds: 3, result: 'lost', actual: '7' })] },
]);

describe('a settled dutch, copied', () => {
  const note = { dutchId: 'd1', label: 'greed', labelLink: null, name: 'The big one', type: null, preAnalysis: 'why', liveAnalysis: '', postAnalysis: 'well' };
  it('fills the tool with its selections and odds, and keeps what the tool held', () => {
    const s = copy(settled, note);
    expect(s.rows.map((r) => [r.name, r.odds])).toEqual([['Jokic 4 pts @4q had 26', '2.00'], ['Murray 8 ast', '3.00']]);
    expect(s.copied).toMatchObject({ ladder: 'lad', dutch: 'd1', results: true, before: INITIAL_TOOL });
    // a copy over a copy goes back one step only
    expect(toolWithDutch(s, { dutch: 'd2', bets: settled, name: 'x' }, undefined, 'lad').copied!.before!.copied!.before).toBeUndefined();
  });
  it('is saved with the ladder’s money split over its odds, and its games, books, labels and results', () => {
    const d = draftOf(copy(settled, note), 1000);
    expect(d).toMatchObject({ games: ['Nuggets vs Suns', 'Lakers vs Heat'], note: { name: 'The big one', label: 'greed', preAnalysis: 'why', postAnalysis: 'well' } });
    const bets = made(d);
    expect(bets.map((b) => [b.stake, b.odds, b.result, b.book, b.label, b.labelWhy])).toEqual([[600, 2, 'won', 'Pinnacle', 'easy', 'by ten'], [400, 3, 'lost', 'Betano', '', '']]);
    expect(bets[0]).toMatchObject({ placedDate: '2026-12-20', gameDate: '2026-12-21', situation: 'live', tvGame: true, money: 'hypothetical', part: '4q', had: 26, legs: [{ sport: 'NBA', game: 'Nuggets vs Suns', market: 'Points', selection: 'Jokic 4 pts', result: 'won', actual: '9' }] });
  });
  it('odds changed after the copy split the stake again', () => {
    const s = copy(settled);
    const bets = made(draftOf({ ...s, rows: s.rows.map((r, i) => (i ? editLine(r, { odds: '2' }) : r)) }, 1000));
    expect(bets.map((b) => [b.stake, b.odds, b.result])).toEqual([[500, 2, 'won'], [500, 2, 'lost']]);
  });
  it('a selection wiped for another one keeps nothing of the old; one edited does', () => {
    const [row] = copy(settled).rows;
    expect(editLine(row!, { name: 'Jokic 5 pts' })).toMatchObject({ copy: { game: 'Nuggets vs Suns' }, split: { result: 'won' } });
    const wiped = editLine(row!, { name: '' });
    expect(wiped).not.toHaveProperty('copy');
    expect(wiped).not.toHaveProperty('split');
  });
  it('a leg added to a won split makes it pending', () => {
    const s = copy(settled);
    const bets = made(draftOf({ ...s, rows: s.rows.map((r, i) => (i ? r : { ...r, legs: [{ id: 9, name: 'Celtics ML', odds: '1.5' }] })) }, 1000));
    expect(bets.map((b) => [b.type, b.result])).toEqual([['combination', 'pending'], ['solo', 'lost']]);
    expect(bets[0]!.legs.map((l) => l.result)).toEqual(['won', 'pending']);
  });
  it('a pending dutch brings no result, and is placed today', () => {
    const s = copy(settled.map((b) => ({ ...b, result: 'pending' as const })));
    expect(s.copied).toMatchObject({ results: false, placedDate: null });
    const bets = made(draftOf(s, 1000));
    expect(bets.map((b) => [b.result, b.placedDate, b.legs[0]!.actual])).toEqual([['pending', '2026-12-24', ''], ['pending', '2026-12-24', '']]);
  });
  it('a cashed-out split gives back its share of the new stake', () => {
    const bets = made(draftOf(copy([{ ...settled[0]!, result: 'cash-out', cashout: 90 }, settled[1]!]), 1000));
    expect(bets[0]).toMatchObject({ stake: 600, result: 'cash-out', cashout: 900 });
  });
});

describe('combinations', () => {
  const both = { selection: 'Celtics ML', game: 'Celtics vs Knicks', odds: 1.5 };
  const combos = dutchBets('d1', [
    { type: 'combination', odds: 3, result: 'won', legs: [leg({ selection: 'A', odds: 2, result: 'won' }), leg({ ...both, result: 'won' })] },
    { type: 'combination', odds: 4, result: 'lost', legs: [leg({ selection: 'B', odds: 3, result: 'lost' }), leg({ ...both, result: 'won' })] },
  ]);
  it('a leg on every split is a shared one, and a book’s own total is kept', () => {
    const s = copy(combos);
    expect(s.shared).toMatchObject([{ name: 'Celtics ML', odds: '1.50' }]);
    expect(s.rows.map((r) => [r.name, r.odds, r.legs, r.total])).toEqual([['A', '2.00', [], undefined], ['B', '3.00', [], '4.00']]);
    const bets = made(draftOf(s, 700));
    expect(bets.map((b) => [b.stake, b.odds, b.result, b.legs.map((l) => l.result)])).toEqual([[400, 3, 'won', ['won', 'won']], [300, 4, 'lost', ['lost', 'won']]]);
  });
  it('a void leg is off the price it pays, not off the one it was placed at', () => {
    const v = copy([{ ...combos[0]!, odds: 1.5, fullOdds: 3, legs: [{ ...combos[0]!.legs[0]!, result: 'void' }, combos[0]!.legs[1]!] }, combos[1]!]);
    expect(made(draftOf(v, 700))[0]).toMatchObject({ stake: 400, odds: 1.5, fullOdds: 3, result: 'won' });
  });
  it('results changed by hand: a leg moves its split, a shared one every split, a split its legs', () => {
    const d = draftOf(copy(combos), 700);
    expect(setCopiedLegResult(d, 1, 0, 'won').rows.map((r) => r.result)).toEqual(['won', 'won']);
    expect(setCopiedLegResult(d, null, 0, 'lost').rows.map((r) => r.result)).toEqual(['lost', 'lost']);
    expect(setSplitResult(d, 1, 'won').rows[1]!.legs[0]!.result).toBe('won');
    expect([resultOf(['won', 'void']), resultOf(['void', 'void']), resultOf(['won', undefined]), resultOf(['pending', 'lost'])]).toEqual(['won', 'void', 'pending', 'lost']);
  });
});

it('on a rung being played: a lost split is lost, a won one waits for the rung', () => {
  const rung = bet({ stake: 100, odds: 1.5, rolloverId: 'lad', betText: 'Celtics ML', legs: [leg({ selection: 'Celtics ML', odds: 1.5 })] });
  const splits = dutchOnRung(rung, made(draftOf(copy(settled), 100, rung.odds)), [2, 3]);
  expect(splits.map((b) => [b.odds, b.result, b.legs.map((l) => l.result)])).toEqual([[3, 'pending', ['pending', 'won']], [4.5, 'lost', ['pending', 'lost']]]);
  expect(firstSplitPatch(splits[0]!)).not.toHaveProperty('result');
  expect(firstSplitPatch(splits[1]!)).toMatchObject({ result: 'lost' });
  const voided = dutchOnRung(rung, made(draftOf(copy([{ ...settled[0]!, result: 'void' }, settled[1]!]), 100, rung.odds)), [2, 3]);
  expect(voided[0]).toMatchObject({ odds: 1.5, fullOdds: 3, result: 'pending' });
});

it('a name, label or note is saved only when there is one', () => {
  expect(noteToSave({})).toBeNull();
  expect(noteToSave({ label: null, name: null, preAnalysis: '' })).toBeNull();
  expect(noteToSave({ label: 'greed', labelLink: 'https://x.y' })).toMatchObject({ label: 'greed', labelLink: 'https://x.y' });
});

it('the original stays when a ladder or a rollover holds it', () => {
  const none = new Map<string, string>();
  expect(whyKept(settled, none)).toBe('');
  expect(whyKept([bet({ rolloverId: 'x' })], none)).toContain('ladder or a rollover');
  expect(whyKept(settled, new Map([['dutch-win:d1', 'lad']]))).toContain('started a ladder');
  expect(whyKept([bet({ toLadder: { amount: 5, ladder: 'x' } })], none)).toContain('started a ladder');
});
