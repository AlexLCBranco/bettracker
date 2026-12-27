// BT-258: what "Copy picture" on the Betting Tool says: one heading, the boxes, each selection once, and "If this many win".
// It is drawn by src/components/ToolPicture.tsx, to be pasted on the whiteboard or in SelfChat.

import { formatAmerican, type DutchResult, type OutcomeRow } from './dutching';
import { formatMoney, formatOdds } from './money';
import { formatPercent } from './stats';
import type { Money } from './types';

export interface PictureBox {
  label: string;
  value: string;
  sub?: string;
  tone?: 'up' | 'down';
}

export interface PictureRow {
  name: string;
  /** "needed" / "found": the split the target odds solve. */
  mark?: string;
  odds: string;
  /** Missing while there is nothing to work out yet. */
  amounts?: { stake: string; share: string; returns: string };
}

export interface ToolPictureData {
  title: string;
  /** "Total stake R$ 100,00", "@ 1.13", "rung 2 of Lakers": beside the title. */
  facts: string[];
  boxes: PictureBox[];
  rows: PictureRow[];
  /** Why there are no amounts, or that the odds lose whichever wins. */
  note?: string;
  outcomes: OutcomeRow[];
  money: Money;
}

export interface ToolPictureInput {
  /** The dutch's name; empty: "Dutch". */
  name?: string;
  /** The ladder it is for: which rung, and the ladder's name when it has one. */
  rung?: { n: number; ladder?: string };
  /** NaN or 0: none typed. */
  stake: number;
  money: Money;
  /** Odds in the order of the rows; null: not known yet. */
  rows: { name: string; odds: number | null; mark?: string }[];
  /** The stakes, one per row; null: not worked out, `why` says why. */
  result: DutchResult | null;
  why?: string;
  outcomes?: OutcomeRow[];
  /** Target odds: what is wanted, and what the empty split needs once it is known. */
  target?: { odds: number | null; needed?: number; real?: number };
}

const tone = (n: number): PictureBox['tone'] => (n > 0 ? 'up' : n < 0 ? 'down' : undefined);

export function toolPicture(x: ToolPictureInput): ToolPictureData {
  const { result: r, target } = x;
  const fmt = (n: number, signed = false) => formatMoney(n, x.money, signed);
  // the centavos of rounding are not worth a line
  const upTo = (lo: number, hi: number, signed = false) => (hi - lo >= 1 ? { sub: `up to ${fmt(hi, signed)}` } : {});
  const boxes: PictureBox[] = [];
  if (target?.needed != null) {
    boxes.push({ label: 'Missing split needs', value: `${formatOdds(target.needed, 2)} ${formatAmerican(target.needed)}` });
    boxes.push(target.real != null ? { label: 'Real combined odds', value: formatOdds(target.real, 2), ...(target.odds != null ? { sub: `target ${formatOdds(target.odds, 2)}` } : {}) } : { label: 'Target combined odds', value: formatOdds(target.odds, 2) });
    if (r) boxes.push({ label: 'Every split returns', value: fmt(r.minReturn), ...upTo(r.minReturn, r.maxReturn) });
  } else if (!target && r) {
    boxes.push({ label: 'Every selection returns', value: fmt(r.minReturn), ...upTo(r.minReturn, r.maxReturn) });
    boxes.push({ label: 'Profit if 1 wins', value: fmt(r.minProfit, true), ...upTo(r.minProfit, r.maxProfit, true), tone: tone(r.minProfit) });
    boxes.push({ label: 'Combined odds', value: formatOdds(r.combinedOdds, 2) });
  }
  const loses = !target && r && r.book >= 1 ? `These odds add up to ${formatPercent(r.book)}: you lose money whichever selection wins.` : undefined;
  return {
    title: target ? `Target odds${target.odds != null ? ` ${formatOdds(target.odds, 2)}` : ''}` : x.name?.trim() || 'Dutch',
    facts: [
      ...(x.stake > 0 ? [`Total stake ${fmt(x.stake)}`] : []),
      ...(!target && r ? [`@ ${formatOdds(r.combinedOdds, 2)}`] : []),
      ...(x.rung ? [`rung ${x.rung.n} of ${x.rung.ladder?.trim() || 'the ladder'}`] : []),
    ],
    boxes,
    rows: x.rows.map((row, i) => ({
      name: row.name,
      ...(row.mark ? { mark: row.mark } : {}),
      odds: row.odds != null && Number.isFinite(row.odds) ? formatOdds(row.odds, target ? 2 : undefined) : '?',
      ...(r ? { amounts: { stake: fmt(r.stakes[i]!), share: formatPercent(r.stakes[i]! / x.stake), returns: fmt(r.returns[i]!) } } : {}),
    })),
    ...((x.why ?? loses) ? { note: x.why ?? loses } : {}),
    outcomes: x.outcomes ?? [],
    money: x.money,
  };
}
