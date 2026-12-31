// BT-333: a pick's spot: set, renamed, joined, and carried wherever a pick is copied.
import { describe, expect, it } from 'vitest';
import { withPicks } from '@/lib/angle';
import { buildIndex, openTop, suggest } from '@/lib/autocomplete';
import { rowCard } from '@/lib/cards';
import { copyLegs } from '@/lib/copyBet';
import { draftSpot, draftToBets, editDutchDraft, withDraftSpot } from '@/lib/dutch';
import { duplicateForm, formFromBet, formToBet, newForm, withType } from '@/lib/form';
import { withLeg } from '@/lib/ladderLegs';
import { readPlanned } from '@/lib/ladderPlan';
import { togglePick } from '@/lib/nextRung';
import { pickForm } from '@/lib/planForm';
import { betResultChanges, settlePatch } from '@/lib/settle';
import { commonSpot, spotCounts, spotMark, spotText } from '@/lib/spot';
import { renamePlanned, renameSpot, samePicks, spotChanges } from '@/lib/spotEdit';
import { mirrorPatch, twinsOf } from '@/lib/twice';
import { bet, dutchBets, leg } from './helpers';

const OUT = 'opponent missing key players';
const legsOf = (c: { patch: { legs?: { spot?: string }[] } }[]) => c.map((x) => x.patch.legs!.map((l) => l.spot ?? ''));

describe('a spot', () => {
  it('is one line of text, or nothing', () => {
    expect(spotText('  opponent \n missing  key players ')).toBe(OUT);
    expect([spotMark(''), spotMark(undefined), spotMark(3), spotMark(' x ')]).toEqual([{}, {}, {}, { spot: 'x' }]);
    expect(commonSpot([{ spot: 'Tank' }, { spot: 'tank' }])).toBe('Tank');
    expect([commonSpot([{ spot: 'Tank' }, {}]), commonSpot([])]).toEqual(['', '']);
  });
  it('goes on every pick of the bets, or on one pick of every split, and comes off', () => {
    const combo = bet({ type: 'combination', legs: [leg({ selection: 'Blazers ML' }), leg({ selection: 'Rockets ML', spot: OUT })] });
    expect(legsOf(spotChanges([combo, bet()], OUT))).toEqual([[OUT, OUT], [OUT]]);
    expect(legsOf(spotChanges([combo], OUT, samePicks([combo.legs[1]!])))).toEqual([]);
    expect(legsOf(spotChanges([combo], '', samePicks([combo.legs[1]!])))).toEqual([['', '']]);
  });
  it('on one pick is on the same pick of the other splits only', () => {
    const [a, b] = dutchBets('d', [{ legs: [leg({ selection: 'A' }), leg({ selection: 'Rockets ML' })] }, { legs: [leg({ selection: 'B' }), leg({ selection: 'Rockets ML' })] }]);
    expect(legsOf(spotChanges([a!, b!], OUT, samePicks([a!.legs[1]!])))).toEqual([['', OUT], ['', OUT]]);
  });
  it('is renamed on every pick that has it, a planned one too, and joined with another', () => {
    const plan = [{ id: 'p', selection: 'Nets ML', odds: null, date: '', spot: 'tired' }, { id: 'q', selection: 'x', odds: null, date: '' }];
    const ladder = { goalRungs: null, goalAmount: null, taken: false, planned: plan };
    const bets = [bet({ legs: [leg({ spot: 'Tired' }), leg({ spot: OUT })] }), bet({ legs: [leg({ spot: 'b2b' })], ladder }), bet()];
    const changes = renameSpot(bets, 'tired', 'b2b');
    expect(changes.map((c) => c.id)).toEqual([bets[0]!.id, bets[1]!.id]);
    expect(changes[0]!.patch.legs!.map((l) => l.spot)).toEqual(['b2b', OUT]);
    expect(changes[1]!.patch).toEqual({ ladder: { ...ladder, planned: [{ ...plan[0], spot: 'b2b' }, plan[1]] } });
    expect(renamePlanned(plan, 'TIRED', 'b2b').map((p) => p.spot)).toEqual(['b2b']);
    expect([renameSpot(bets, 'tired', ' '), renameSpot(bets, '', 'x')]).toEqual([[], []]);
  });
  it('is in his list, the most used first, from planned picks too', () => {
    const bets = [bet({ legs: [leg({ spot: OUT })] }), bet({ legs: [leg({ spot: OUT })] }), bet({ legs: [leg({ spot: 'b2b' })] })];
    const index = buildIndex(bets, [], [{ spot: 'rest game' }, {}]);
    expect(openTop(index, 'spot', 8)).toEqual([OUT, 'b2b', 'rest game']);
    expect(suggest(index, 'spot', 'key')).toEqual([OUT]);
    expect(spotCounts(bets, ['b2b', OUT, 'rest game']).map((x) => x.picks)).toEqual([2, 1, 0]);
  });
});

describe('it goes with its pick', () => {
  const solo = bet({ betText: '', legs: [leg({ selection: 'Blazers ML', spot: OUT })] });
  const combo = bet({ type: 'combination', betText: '', legs: [leg({ selection: 'Blazers ML', spot: OUT }), leg({ selection: 'Rockets ML' })] });
  it('through the form, a duplicate and "Copy from a bet"', () => {
    for (const b of [solo, combo]) {
      const v = formToBet(formFromBet(b));
      expect(v.ok && v.value.legs.map((l) => l.spot)).toEqual(b.legs.map((l) => l.spot));
      const d = formToBet(duplicateForm(b));
      expect(d.ok && d.value.legs[0]!.spot).toBe(OUT);
      expect(copyLegs({ kind: 'pending', bet: b })[0]!.spot).toBe(OUT);
    }
    expect(withType({ ...formFromBet(solo) }, 'combination', '', true).legs[0]!.spot).toBe(OUT);
  });
  it('onto a ladder’s rung, and through a settle', () => {
    expect(withLeg(bet(), { selection: 'Nets ML', odds: 2, spot: OUT }).legs.map((l) => l.spot)).toEqual([undefined, OUT]);
    const patch = betResultChanges([combo], combo, 'won').map(settlePatch)[0]!;
    expect(patch.legs?.[0]!.spot).toBe(OUT);
  });
  it('from a planned pick to its bet: placed, clicked on a rung, or taken off the plan by a bet typed by hand', () => {
    const [p] = readPlanned([{ id: 'p', selection: 'Blazers ML', odds: 1.5, date: '2026-12-29', spot: ` ${OUT} ` }]);
    expect(p!.spot).toBe(OUT);
    expect(pickForm([p!]).spot).toBe(OUT);
    expect(pickForm([p!, { ...p!, spot: undefined }]).legs!.map((l) => l.spot)).toEqual([OUT, undefined]);
    const base = newForm({ book: '', sport: '', situation: 'pregame', type: 'combination' });
    expect(togglePick(base, p!, true, false).legs.some((l) => l.spot === OUT)).toBe(true);
    const plan = [{ ...p!, createdAt: '2026-12-29T12:00:00.000Z' }];
    expect(withPicks([bet({ legs: [leg({ selection: 'blazers win' })] })], plan)[0]!.legs[0]!.spot).toBe(OUT);
    expect(withPicks([bet({ legs: [leg({ selection: 'blazers win', spot: 'own' })] })], plan)[0]!.legs[0]!.spot).toBe('own');
  });
  it('one box for a dutch: every leg, unless a leg has its own', () => {
    const d = editDutchDraft(dutchBets('d', [{}, {}]));
    const on = withDraftSpot(d, OUT);
    expect(draftSpot(on)).toEqual({ text: OUT, mixed: false });
    const made = draftToBets(on, 'Bet365', 'd');
    expect(made.ok && made.value.flatMap((b) => b.legs.map((l) => l.spot))).toEqual([OUT, OUT]);
    const two = dutchBets('d', [{ legs: [leg({ selection: 'A', spot: OUT })] }, { legs: [leg({ selection: 'B' })] }]);
    const mixed = editDutchDraft(two);
    expect(draftSpot(mixed)).toEqual({ text: '', mixed: true });
    const same = draftToBets(mixed, 'Bet365', 'd');
    expect(same.ok && same.value.flatMap((b) => b.legs.map((l) => l.spot))).toEqual([OUT, undefined]);
  });
  it('is shared by a bet logged twice, and a different one unties them', () => {
    const a = bet({ noBrainer: true, pair: { id: 't', n: 1 }, legs: [leg({ spot: OUT })] });
    const z = { ...a, id: 'z', pair: { id: 't', n: 2 as const } };
    expect(twinsOf(a, [a, z])?.get(a.id)?.id).toBe('z');
    expect(mirrorPatch(a, z, spotChanges([a], 'b2b')[0]!.patch)!.legs![0]!.spot).toBe('b2b');
    expect(twinsOf(a, [a, { ...z, legs: [{ ...z.legs[0]!, spot: 'b2b' }] }])).toBeNull();
  });
  it('is said once on a card: on its title when all of it has it, else on the picks that do', () => {
    expect(rowCard({ kind: 'bet', bet: solo }).spot).toBe(OUT);
    const c = rowCard({ kind: 'bet', bet: combo });
    expect([c.spot, c.lines.map((l) => l.spot)]).toEqual([undefined, [OUT, undefined]]);
    const d = rowCard({ kind: 'dutch', dutchId: 'd', bets: dutchBets('d', [{ legs: [leg({ spot: OUT })] }, { legs: [leg({ spot: OUT })] }]) });
    expect([d.spot, d.lines.map((l) => l.spot)]).toEqual([OUT, [undefined, undefined]]);
  });
});
