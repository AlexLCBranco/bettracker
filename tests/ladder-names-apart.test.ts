// BT-189: waiting ladder amounts from dutches that read the same are told apart by the side whose payout they hold.
import { describe, expect, it } from 'vitest';
import type { WinSource } from '@/lib/betSource';
import { winNames, winNamesApart, winSide } from '@/lib/ladderStart';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

/** "Jenkins 20 pts or 6 ass" with these stakes and results, both at 2.00. */
const jenkins = (id: string, pts: Partial<Bet>, ass: Partial<Bet>) => [bet({ dutchId: id, betText: 'Jenkins 20 pts', ...pts }), bet({ dutchId: id, betText: 'Jenkins 6 ass', ...ass })];
const double = (dutch: string): WinSource => ({ kind: 'dutch-win', dutch });
const one = (id: string): WinSource => ({ kind: 'bet-win', of: 'dutch', id });
const won = { result: 'won' } as const;
const lost = { result: 'lost' } as const;
const apart = (bets: Bet[], ...sources: (WinSource | null)[]) => winNamesApart(sources.map((source) => [{ source }]), { bets, batches: [], notes: {} });

describe('the "from" of waiting amounts', () => {
  it('names the side that won when one of them won on each', () => {
    const bets = [...jenkins('a', won, lost), ...jenkins('b', lost, won)];
    expect(winNames([{ source: one('a') }], { bets, batches: [], notes: {} })).toBe(winNames([{ source: one('b') }], { bets, batches: [], notes: {} }));
    expect(apart(bets, one('a'), one('b'))).toEqual(['Jenkins 20 pts', 'Jenkins 6 ass']);
  });
  it('a double win: the side that rides, the bigger payout', () => {
    const bets = [...jenkins('a', { ...won, stake: 300 }, won), ...jenkins('b', won, { ...won, stake: 300 })];
    expect(apart(bets, double('a'), double('b'))).toEqual(['Jenkins 20 pts', 'Jenkins 6 ass']);
  });
  it('keeps the dutch’s name when it is the only one, or when both hold the same side', () => {
    const bets = [...jenkins('a', won, lost), ...jenkins('b', won, lost)];
    expect(apart(bets, one('a'), null)).toEqual(['Jenkins 20 pts or 6 ass', 'a typed amount']);
    expect(apart(bets, one('a'), one('b'))).toEqual(['Jenkins 20 pts or 6 ass', 'Jenkins 20 pts or 6 ass']);
    expect(winSide({ kind: 'pp-win', batch: 'b', ticket: 't' }, { bets, batches: [], notes: {} })).toBeNull();
  });
});
