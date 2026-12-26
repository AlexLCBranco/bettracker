// BT-209, BT-214: how a line of "Players & teams" and of the popup behind a number writes its amounts and its result.

import type { RecordNet } from '@/lib/marketRecord';
import { formatMoney } from '@/lib/money';
import type { Tone } from '@/lib/tone';
import type { Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { MONEY_NAME, type Amount, type Figures } from '@/lib/who';
import { MONEY_TEXT } from './moneyStyle';

const SQUARE: Record<Tone, string> = { win: 'bg-emerald-500', loss: 'bg-red-500', partial: 'bg-amber-400', neutral: 'bg-zinc-500', pending: 'bg-zinc-700', alive: 'bg-blue-500' };
const SAID: Record<Tone, string> = { win: 'Won', loss: 'Lost', partial: 'Half won or half lost', neutral: 'Even', pending: 'Pending', alive: 'Lives' };

export const amountTone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

export const ResultSquare = ({ tone }: { tone: Tone }) => <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${SQUARE[tone]}`} role="img" aria-label={SAID[tone]} title={SAID[tone]} />;

/** Units with the money next to them, one line per kind of money; money alone without a unit size. */
export function Amounts({ of, small }: { of: { money: Money; paid: Money; amount: Amount; signed?: boolean }[]; small?: boolean }) {
  if (!of.length) return <span className="text-zinc-500">-</span>;
  return of.map(({ money, paid, amount: { amount, units }, signed }) => {
    const said = formatMoney(amount, paid, signed);
    return (
      <span key={money} className={`block whitespace-nowrap ${signed ? amountTone(amount) : MONEY_TEXT[money]}`} title={of.length > 1 || money !== 'real' ? MONEY_NAME[money] : undefined}>
        {units != null ? formatUnits(units, signed) : said}
        {units != null && <span className={`ml-1.5 font-normal text-zinc-500 ${small ? 'text-[11px]' : 'text-sm'}`}>{said}</span>}
      </span>
    );
  });
}

export const netAmounts = (nets: RecordNet[]) => nets.map((n) => ({ money: n.money, paid: n.paid, amount: { amount: n.profit, units: n.units }, signed: true }));
/** Nothing settled: no net. */
export const settledNet = (f: Figures) => (f.bets > f.pending ? netAmounts(f.money) : []);
