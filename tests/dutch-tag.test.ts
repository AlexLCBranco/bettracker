// BT-88: a dutch's row and card start with "Dutch · <type>", then its name.
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { dutchTag, isDutchIsh } from '@/lib/dutchName';
import { dutch } from '@/lib/dutching';
import { emptyDutchNote } from '@/lib/dutchNotes';
import { dutchBets, leg } from './helpers';

const solo = (selection: string) => ({ legs: [leg({ selection })] });

describe('the dutch tag', () => {
  it('says the type beside the word Dutch, or just Dutch with no type', () => {
    expect(dutchTag('single')).toBe('Dutch · Single player');
    expect(dutchTag('multi')).toBe('Dutch · Multi player');
    expect(dutchTag(null)).toBe('Dutch');
    expect(dutchTag(undefined)).toBe('Dutch');
  });
  it("a dutch's card carries the tag, from its splits or set by hand, and keeps the name as its title", () => {
    const bets = dutchBets('d', [solo('Jenkins 30 pts'), solo('Jenkins 6 ast')]);
    expect(rowCard({ kind: 'dutch', dutchId: 'd', bets })).toMatchObject({ tag: 'Dutch · Single player', title: 'Jenkins 30 pts or 6 ast' });
    const notes = { d: { ...emptyDutchNote('d'), type: 'multi' as const } };
    expect(rowCard({ kind: 'dutch', dutchId: 'd', bets }, { dutchNotes: notes }).tag).toBe('Dutch · Multi player');
  });
});

describe('dutch-ish: the splits do not pay the same', () => {
  it('Trae 1000 @ 3.40 and Davis 1000 @ 3.50 is dutch-ish', () => {
    expect(isDutchIsh([{ stake: 1000, odds: 3.4 }, { stake: 1000, odds: 3.5 }])).toBe(true);
    expect(dutchTag('multi', true)).toBe('Dutch-ish · Multi player');
    expect(dutchTag(null, true)).toBe('Dutch-ish');
  });
  it('a dutch from the dutch helper is exact, at centavos or whole reais, whatever the stake and odds', () => {
    for (const step of [0.01, 1])
      for (const total of [10, 37, 100, 1000, 5000])
        for (const odds of [[2.1, 1.9], [3.4, 3.5], [1.25, 6, 11], [8, 9, 12, 15]]) {
          const d = dutch(total, odds, step);
          if ('error' in d) continue;
          expect(isDutchIsh(d.stakes.map((stake, i) => ({ stake, odds: odds[i]! }))), `${total} ${odds} ${step}`).toBe(false);
        }
  });
  it('one bet is not a dutch-ish anything; the row tag reads it from the bets', () => {
    expect(isDutchIsh([{ stake: 10, odds: 2 }])).toBe(false);
    const card = rowCard({ kind: 'dutch', dutchId: 'd', bets: dutchBets('d', [{ stake: 10, odds: 2, ...solo('A') }, { stake: 10, odds: 3, ...solo('B') }]) }, { dutchNotes: { d: { ...emptyDutchNote('d'), type: 'multi' } } });
    expect(card?.tag).toBe('Dutch-ish · Multi player');
  });
});
