// BT-309: a mission's bonus and the PP batch it was played on: which link holds, what is offered, what it paid.
import { describe, expect, it } from 'vitest';
import { validateEntry, type MoneyEntry } from '@/lib/bankroll';
import { batchesToTie, betsToTie, bonusesToday, bonusPlay, limitedBonuses, missionOfBatch, missionsToTie, remindText, usesBonus } from '@/lib/missionBonus';
import { claimEntry, validateMission, type Mission } from '@/lib/missions';
import { missionRuns, missionTotal } from '@/lib/missionStats';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';
import { validateBatch, type PPBatch } from '@/lib/pp';

const mission = (id: string, over: Record<string, unknown> = {}): Mission => {
  const v = validateMission({ book: 'Bet365', task: id, target: 40, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 25, claimEntryId: `e-${id}`, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: '2026-12-01T00:00:00Z', updatedAt: '' };
};
const legs = [
  { id: 'a', selection: 'a', odds: 3, tier: 'mm', result: 'won' },
  { id: 'b', selection: 'b', odds: 5, tier: 'mm', result: 'lost' },
  { id: 'c', selection: 'c', odds: 9, tier: 'mm', result: 'pending' },
  { id: 'v', selection: 'v', odds: 2, tier: 'mm', result: 'void' },
];
/** One PP per leg given, stake 10. */
const batch = (id: string, on: { leg: string; bonus?: boolean; placed?: boolean }[] = [], over: Record<string, unknown> = {}): PPBatch => {
  const v = validateBatch({ name: id, placedDate: '2026-12-12', book: 'Bet365', stake: 10, money: 'bonus', legs, tickets: on.map((t, i) => ({ id: `t${i}`, number: i + 1, legIds: [t.leg], placed: t.placed ?? true, bonus: t.bonus })), ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: `2026-12-12T00:00:0${id.length}Z`, updatedAt: '' };
};
const m = mission('m');
const from = { bonusFrom: 'm' };

describe('what the bonus paid', () => {
  it('not tied, nothing placed, running, settled', () => {
    expect(bonusPlay(m, [batch('b')])).toEqual({ amount: 25, money: 'bonus', wins: 'real', batch: null, bets: [], state: 'none', paid: 0 });
    expect(bonusPlay(m, [batch('b', [{ leg: 'a', placed: false }, { leg: 'v' }], from)])).toMatchObject({ batch: { id: 'b' }, state: 'waiting' });
    expect(bonusPlay(m, [batch('b', [{ leg: 'a' }, { leg: 'c' }], from)])).toMatchObject({ state: 'running', paid: 0 });
    // the winnings only: 10 at 3.00 = 20
    expect(bonusPlay(m, [batch('b', [{ leg: 'a' }, { leg: 'b' }], from)])).toMatchObject({ state: 'paid', paid: 20 });
  });

  it('only the PPs on the bonus: his own neither pay nor keep it running', () => {
    const mixed = batch('b', [{ leg: 'a', bonus: true }, { leg: 'a' }, { leg: 'c' }], { ...from, money: 'real', bonus: 10 });
    expect(bonusPlay(m, [mixed])).toMatchObject({ state: 'paid', paid: 20 });
  });

  it('only a claimed bonus has one', () => {
    expect(bonusPlay(mission('m', { claimEntryId: null }), [])).toBeNull();
    expect(bonusPlay(mission('m', { rewardMoney: 'real' }), [])).toBeNull();
  });
});

describe('the link', () => {
  it('holds only while both sides are there, and the batch uses a real bonus', () => {
    const b = batch('b', [], from);
    expect(missionOfBatch(b, [m], [b])?.id).toBe('m');
    expect(missionOfBatch(b, [], [b])).toBeNull();
    expect(missionOfBatch(b, [mission('m', { claimEntryId: null })], [b])).toBeNull();
    const play = batch('b', [], { ...from, money: 'hypothetical', bonus: 10 });
    expect(usesBonus(play)).toBe(false);
    expect(missionOfBatch(play, [m], [play])).toBeNull();
    expect(bonusPlay(m, [play])!.batch).toBeNull();
  });

  it('one mission, one batch: the first made', () => {
    const [first, second] = [batch('b', [], from), batch('bb', [], from)];
    expect(missionOfBatch(first, [m], [second, first])?.id).toBe('m');
    expect(missionOfBatch(second, [m], [second, first])).toBeNull();
  });

  it('a batch is offered the claimed bonuses at its book not on another one, newest first', () => {
    const all = [m, mission('new', { startDate: '2026-12-05', book: 'bet365' }), mission('open', { claimEntryId: null }), mission('real', { rewardMoney: 'real' }), mission('far', { book: 'Betano' }), mission('used')];
    const b = batch('b', [], from);
    const bs = [b, batch('bb', [], { bonusFrom: 'used' })];
    expect(missionsToTie('Bet365', 'b', all, bs).map((x) => x.id)).toEqual(['new', 'm']);
    expect(missionsToTie('Bet365', null, all, bs).map((x) => x.id)).toEqual(['new']);
    // its own stays there when the batch's book is changed
    expect(missionsToTie('Superbet', 'b', all, bs).map((x) => x.id)).toEqual(['m']);
  });

  it('a mission is offered the bonus batches at its book with no mission yet', () => {
    const bs = [batch('b', [], from), batch('bb'), batch('bbb', [], { placedDate: '2026-12-14', bonusFrom: 'gone' }), batch('x', [], { money: 'real' }), batch('y', [], { book: 'Betano' })];
    expect(batchesToTie(m, [m], bs).map((b) => b.id)).toEqual(['bbb', 'bb']);
  });
});

describe('BT-311: a bonus for one game only', () => {
  const only = { game: 'Brazil x Chile', date: '2026-12-15', situation: 'live' };
  const tied = (over: Record<string, unknown> = {}) => mission('m', { only, ...over });
  const claimed = (m: Mission, date = '2026-12-12'): MoneyEntry => {
    const v = validateEntry(claimEntry(m, date));
    if (!v.ok) throw new Error(v.error);
    return { ...v.value, id: `e-${m.id}`, createdAt: '', updatedAt: '' };
  };
  const play = (over: Partial<Bet> = {}, game = 'Chile vs Brazil') =>
    bet({ id: 'b', money: 'bonus', stake: 25, odds: 3, situation: 'live', placedDate: '2026-12-15', gameDate: '2026-12-15', legs: [leg({ sport: 'Football', game })], ...over });

  it('the mission keeps the game, its date and live or pregame; for a reward in bonus money only', () => {
    expect(tied().only).toEqual(only);
    expect(tied({ rewardMoney: 'real' }).only).toBeNull();
    expect(mission('m').only).toBeNull();
    const says = (o: unknown) => validateMission({ ...tied(), only: o });
    expect(says({ game: 'Brazil x Chile' })).toMatchObject({ ok: false, error: 'The game the bonus is for needs its date' });
    expect(says({ date: '2026-12-15' })).toMatchObject({ ok: false });
    expect(says({ ...only, situation: 'later' })).toMatchObject({ ok: false });
    expect(says({ ...only, situation: '' })).toMatchObject({ ok: true, value: { only: { situation: '' } } });
  });

  it("the claim's entry is gone after that date, says the limit and keeps the mission", () => {
    expect(claimed(tied())).toMatchObject({ date: '2026-12-12', expiry: '2026-12-15', mission: 'm', note: 'Mission: m · only on Brazil x Chile (15/12/2026), live' });
    // claimed after the game: dated then, so it still reads; a long task never cuts the limit off
    expect(claimed(tied(), '2026-12-20')).toMatchObject({ date: '2026-12-15', expiry: '2026-12-15' });
    expect(claimed(tied({ task: 'x'.repeat(200) })).note).toMatch(/^Mission: x+ · only on Brazil x Chile \(15\/12\/2026\), live$/);
    expect(claimed(mission('m'))).toMatchObject({ expiry: null, note: 'Mission: m' });
  });

  it("it is reminded of on the game's day only, until it is played, whatever the note says", () => {
    const m = tied();
    const entry = { ...claimed(m), note: 'renamed' };
    const on = (day: string, missions = [m], entries = [entry], bets: Bet[] = []) => bonusesToday(limitedBonuses(missions, entries, [], bets), day).map(remindText);
    expect(on('2026-12-15')).toEqual([expect.stringMatching(/^B\$\s25,00 bonus to play on Brazil x Chile today, live$/)]);
    expect([on('2026-12-14'), on('2026-12-16')]).toEqual([[], []]);
    expect(on('2026-12-15', [m], [])).toEqual([]); // taken out of the bankroll by hand
    expect(on('2026-12-15', [mission('m')])).toEqual([]);
    const with1 = [{ ...m, bonusBets: ['b'] }];
    expect(on('2026-12-15', with1, [entry], [play()])).toEqual([]);
    // a void bet gives the bonus back, a deleted one never was
    expect(on('2026-12-15', with1, [entry], [play({ result: 'void' })])).toHaveLength(1);
    expect(on('2026-12-15', with1)).toHaveLength(1);
  });

  it('only a bonus bet at that book, on that game and date, and live, is offered', () => {
    const m = tied();
    const offered = (b: Bet, all: Mission[] = [m], more: Bet[] = []) => betsToTie(m, [b], all, [b, ...more]).length;
    expect(offered(play())).toBe(1);
    expect(offered(play({ money: 'real' }))).toBe(0);
    expect(offered(play({ book: 'Betano' }))).toBe(0);
    expect(offered(play({ situation: 'pregame' }))).toBe(0);
    expect(offered(play({ gameDate: '2026-12-16' }))).toBe(0);
    expect(offered(play({}, 'Brazil x Peru'))).toBe(0);
    expect(offered(play({ legs: [leg({ sport: 'Football', game: 'Brazil x Chile' }), leg({ sport: 'Football', game: 'Peru x Bolivia' })] }))).toBe(0);
    // live as a whole: the dutch's other split is
    expect(offered(play({ situation: 'pregame', dutchId: 'd' }), [m], [play({ id: 'b2', dutchId: 'd' })])).toBe(1);
    // already what another bonus was played with
    expect(offered(play(), [m, mission('other', { bonusBets: ['b'] })])).toBe(0);
    const either = tied({ only: { ...only, situation: '' } });
    expect(betsToTie(either, [play({ situation: 'pregame' })], [either], [])).toHaveLength(1);
  });

  it('the bet it was played with says what it paid: the winnings only; no batch is offered then', () => {
    const m = tied({ bonusBets: ['b'] });
    expect(bonusPlay(m, [], [play()])).toMatchObject({ state: 'running', paid: 0, bets: [{ id: 'b' }] });
    expect(bonusPlay(m, [], [play({ result: 'won' })])).toMatchObject({ state: 'paid', paid: 50 });
    expect(bonusPlay(m, [], [play({ result: 'lost' })])).toMatchObject({ state: 'paid', paid: 0 });
    expect(bonusPlay(m, [], [play({ result: 'void' })])).toMatchObject({ state: 'none', bets: [] });
    // the halves of a split shot are that bet
    const half = (id: string) => play({ id, stake: 12.5, result: 'won', splitFrom: { bet: 'b' } as Bet['splitFrom'] });
    expect(bonusPlay(m, [], [half('h1'), half('h2')])).toMatchObject({ paid: 50 });
    expect(missionsToTie('Bet365', null, [m], [], [play()])).toEqual([]);
    expect(missionsToTie('Bet365', null, [m], [], [])).toHaveLength(1);
  });

  it("in the stats it is the bonus's worth once, never a mission's own bet as well", () => {
    const m = tied({ bonusBets: ['b'], counts: 'both', endDate: '2026-12-20' });
    const own = bet({ id: 'own', placedDate: '2026-12-02', stake: 40, result: 'lost' });
    const runs = missionRuns([m], [own, play({ result: 'won' })], '2026-12-21');
    expect(missionTotal(runs)).toMatchObject({ bets: 1, net: { real: -40 }, paid: { real: 50 }, plus: { real: 10 }, unplayed: 0 });
  });
});
