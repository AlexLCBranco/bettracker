// BT-312: an H$ bet made for a hypothetical mission is out of the bet log: in `missionBets`, and in none of the log's totals.
import { describe, expect, it } from 'vitest';
import { bankroll } from '@/lib/bankroll';
import { readSource } from '@/lib/betSource';
import { countBets } from '@/lib/dutch';
import { headline } from '@/lib/headline';
import { canGoApart, splitLog, withDutch } from '@/lib/missionLog';
import { claimEntry, conditionsText, countsText, lossBackText, missionBets, missionMarks, missionProgress, missionsFor, notCounting, progressText, validateMission, type Mission } from '@/lib/missions';
import { missionRuns, missionTotal } from '@/lib/missionStats';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const TODAY = '2026-12-05';
const mission = (over: Record<string, unknown> = {}, id = 'h'): Mission => {
  const v = validateMission({ book: 'Bet365', task: 'bet H$ 1000', counts: 'hypothetical', target: 1000, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 1000, ...over });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id, createdAt: '2026-12-01T00:00:00Z', updatedAt: '' };
};
const made = (over: Partial<Bet> = {}, id = 'h'): Bet => bet({ money: 'hypothetical', placedDate: '2026-12-02', source: { kind: 'mission', mission: id }, ...over });
const text = (s: string) => s.replace(/\s/g, ' ');

describe('the log and the bets apart', () => {
  const m = mission();
  const real = mission({ counts: 'real' }, 'r');
  const log = [bet({ result: 'won' }), bet({ money: 'hypothetical', result: 'lost' }), bet({ money: 'hypothetical' })];
  const off = [made({ result: 'won', odds: 3 }), made({ result: 'lost' }), made()];

  it('a bet for an H$ mission is in missionBets and changes no count, record, net, wagered, open amount or bankroll', () => {
    const split = splitLog([...log, ...off], [m, real]);
    expect(split.missionBets).toEqual(off);
    expect(split.log).toEqual(log);
    expect(countBets(split.log)).toEqual(countBets(log));
    expect(headline(split.log, 'hypothetical', false)).toEqual(headline(log, 'hypothetical', false));
    expect(headline([...log, ...off], 'hypothetical', false)).not.toEqual(headline(log, 'hypothetical', false));
    expect(bankroll([], split.log, TODAY)).toEqual(bankroll([], log, TODAY));
  });

  it('only H$, only for a hypothetical mission that is there; with none the log is the same list', () => {
    const all = [made({ money: 'real' }), made({}, 'r'), made({}, 'gone'), ...log];
    expect(splitLog(all, [m, real]).log).toBe(all);
    expect(splitLog([...log, ...off], []).log).toHaveLength(6);
  });

  it('a dutch goes as a whole; a bet in a shot or a ladder, one that started a ladder, and real money cannot go', () => {
    const d = dutchBets('d', [{ money: 'hypothetical' }, { money: 'hypothetical' }]);
    const none = new Map<string, string>();
    expect(withDutch(d[0]!, [...log, ...d])).toEqual(d);
    expect(canGoApart(d[0]!, d, none)).toBe(true);
    expect(canGoApart(d[0]!, d, new Map([['dutch-win:d', 'x']]))).toBe(false);
    const h = bet({ money: 'hypothetical' });
    expect(canGoApart(h, [h], none)).toBe(true);
    expect(canGoApart(h, [h], new Map([[`bet-win:${h.id}`, 'x']]))).toBe(false);
    for (const over of [{ rolloverId: 'x' }, { money: 'real' as const }]) expect(canGoApart({ ...h, ...over }, [h], none)).toBe(false);
  });
});

describe('what counts for a hypothetical mission', () => {
  it('the rule alone never counts an H$ bet; made for it, or put on it by hand, it does', () => {
    const plain = bet({ money: 'hypothetical', placedDate: '2026-12-02' });
    const m = mission();
    expect(missionBets(m, [plain, made({}, 'other')])).toEqual([]);
    expect(missionMarks([m], [plain], TODAY).size).toBe(0);
    const b = made({ stake: 400 });
    expect(missionBets(m, [plain, b])).toEqual([b]);
    expect(missionBets(mission({ added: [plain.id] }), [plain])).toEqual([plain]);
    expect(text(progressText(m, missionProgress(m, [plain, b], TODAY)))).toBe('H$ 400,00 of H$ 1.000,00');
    expect(missionProgress(m, [b, made({ stake: 600 })], TODAY).state).toBe('done');
  });

  it('one that breaks a condition is listed with why and moves nothing, by hand too', () => {
    const [ok, low, other] = [made({ odds: 2 }), made({ odds: 1.2 }), bet({ money: 'hypothetical', placedDate: '2026-12-02', book: 'Betano' })];
    const m = mission({ minOdds: 1.5, added: [other.id] });
    expect(missionBets(m, [ok, low, other])).toEqual([ok]);
    expect(notCounting(m, [ok, low, other]).map((x) => [x.bet.id, x.why.length])).toEqual([[low.id, 1], [other.id, 1]]);
    expect(notCounting(m, [ok, low, other])[1]!.why).toEqual(['at another book']);
    // on every other mission: none
    expect(notCounting(mission({ counts: 'real', added: [low.id] }), [low])).toEqual([]);
  });

  it('a real or bonus mission is as it was: by the rule, never an H$ bet', () => {
    const real = bet({ placedDate: '2026-12-02' });
    expect(missionBets(mission({ counts: 'real' }), [real, made(), bet({ money: 'hypothetical', placedDate: '2026-12-02' })])).toEqual([real]);
  });
});

describe('its money and words', () => {
  it('pays in H$ whatever was asked, and the claim is an H$ entry', () => {
    const m = mission({ rewardMoney: 'real' });
    expect(m.rewardMoney).toBe('hypothetical');
    expect(claimEntry(m, TODAY)).toMatchObject({ money: 'hypothetical', amount: 1000 });
    expect(conditionsText(m)).toBe('hypothetical bets made for it');
    expect(countsText([m])).toBe('hypothetical bets made for them');
    expect(countsText([m, mission({ counts: 'real' })])).toBe('real-money bets and the hypothetical bets made for them');
    // a deposit has no bets: it stays in the money picked
    expect(mission({ targetKind: 'deposit', rewardMoney: 'bonus' })).toMatchObject({ counts: 'real', rewardMoney: 'bonus' });
  });

  it('a loss-back on H$ is in H$', () => {
    const m = mission({ targetKind: 'loss-back', target: 0, backPct: 10, rewardAmount: undefined });
    const p = missionProgress(m, [made({ result: 'lost' })], TODAY);
    expect(text(lossBackText(m, { state: p.state, back: p.back! }))).toBe('Net so far -H$ 100,00 · would pay H$ 10,00 now');
  });

  it('the stats keep H$ apart from real money', () => {
    const m = mission({ claimEntryId: 'e' });
    const real = mission({ counts: 'real' }, 'r');
    const total = missionTotal(missionRuns([m, real], [made({ result: 'won' }), bet({ placedDate: '2026-12-02', result: 'lost' })], TODAY));
    expect(total).toMatchObject({ net: { real: -100, hypothetical: 100 }, staked: { real: 100, hypothetical: 100 }, paid: { real: 0, hypothetical: 1000 } });
  });
});

describe('"For mission…"', () => {
  it('offers the active missions whose money the bet is in, and the one it is on already', () => {
    const list = [mission(), mission({ counts: 'both' }, 'both'), mission({ counts: 'bonus' }, 'bonus'), mission({ endDate: '2026-12-02' }, 'over'), mission({ targetKind: 'deposit' }, 'dep')];
    const ids = (money: Bet['money'], keep = '') => missionsFor(list, [], money, TODAY, keep, '2026-12-05T12:00').map((m) => m.id);
    expect(ids('hypothetical')).toEqual(['h']);
    expect(ids('real')).toEqual(['both']);
    expect(ids('bonus').sort()).toEqual(['bonus', 'both']);
    expect(ids('hypothetical', 'over')).toEqual(['over', 'h']);
  });
  it('a source with no system is read, one with a wrong system is not', () => {
    expect(readSource({ kind: 'mission', mission: 'h' })).toEqual({ kind: 'mission', mission: 'h' });
    expect(readSource({ kind: 'mission', mission: 'h', system: 'nope' })).toBeNull();
    expect(readSource({ kind: 'mission' })).toBeNull();
  });
  it('legs keep their own words', () => {
    // the rule reads the legs of an H$ bet as of any other
    const m = mission({ sport: 'Football' });
    expect(missionBets(m, [made(), made({ legs: [leg({ sport: 'Football' })] })])).toHaveLength(1);
  });
});
