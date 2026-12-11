// BT-89: a rollover's row says "Rollover", then its bets joined by " + ".
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { rolloverName } from '@/lib/dutchName';
import { emptyDutchNote } from '@/lib/dutchNotes';
import { bet, leg } from './helpers';

const at = (i: number) => `2026-11-25T12:00:0${i}.000Z`;
const step = (i: number, betText: string, over: Parameters<typeof bet>[0] = {}) => bet({ id: `b${i}`, rolloverId: 'ro', betText, createdAt: at(i), ...over });

describe('the rollover name', () => {
  it('two bets, in order', () => {
    expect(rolloverName(undefined, [step(1, 'Knicks ML'), step(0, 'Celtics ML', { result: 'won', banked: true })])).toBe('Celtics ML + Knicks ML');
  });
  it('three bets', () => {
    const bets = [step(0, 'Celtics ML', { result: 'won', banked: true }), step(1, 'Knicks ML', { result: 'won', banked: true }), step(2, 'Jokic 10+ ast')];
    expect(rolloverName(undefined, bets)).toBe('Celtics ML + Knicks ML + Jokic 10+ ast');
  });
  it('a dutch placed as a leg is said by its name (written from its splits, or typed)', () => {
    const bets = [
      step(0, 'Celtics ML', { result: 'won', banked: true }),
      step(1, '', { dutchId: 'dl', legs: [leg({ selection: 'Franz 30 pts' })] }),
      step(2, '', { dutchId: 'dl', legs: [leg({ selection: 'Franz 10 ast' })] }),
    ];
    expect(rolloverName(undefined, bets)).toBe('Celtics ML + Franz 30 pts or 10 ast');
    expect(rolloverName(undefined, bets, { dl: { ...emptyDutchNote('dl'), name: 'Franz night' } })).toBe('Celtics ML + Franz night');
  });
  it('a name typed for the rollover wins', () => {
    expect(rolloverName({ ...emptyDutchNote('ro'), name: 'Sunday run' }, [step(0, 'Celtics ML'), step(1, 'Knicks ML')])).toBe('Sunday run');
  });
  it('its card is tagged Rollover and named the same way', () => {
    const card = rowCard({ kind: 'rollover', rolloverId: 'ro', bets: [step(0, 'Celtics ML', { result: 'won', banked: true }), step(1, 'Knicks ML')] });
    expect(card).toMatchObject({ kind: 'rollover', tag: 'Rollover', title: 'Celtics ML + Knicks ML', count: '×2' });
  });
});
