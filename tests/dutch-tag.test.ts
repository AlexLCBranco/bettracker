// BT-88: a dutch's row and card start with "Dutch · <type>", then its name.
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { dutchTag } from '@/lib/dutchName';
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
