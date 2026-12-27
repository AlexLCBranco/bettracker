// BT-217: the lines under Overtime on Analytics: how many bets an injury, a coaching decision, undeniable bullshit and a
// blowout took, and the net without them. Counted by row (src/lib/labelTally.ts), as the injury chip counts.

import type { DutchNotes } from './dutchNotes';
import { groupOutcome } from './dutch';
import { isInjuryLabel } from './injury';
import { BULLSHIT_REASONS, isBlowoutLabel, isBullshitLabel, reasonKey, reasonsFor, UNEXPECTED_BLOWOUT } from './labelReasons';
import { COACHING_LABEL } from './labelStarters';
import { labelTally, settledProfit, type LabelledRow, type LabelMatch } from './labelTally';
import { netsOf, pastBet } from './marketRecord';
import { normalize } from './normalize';
import { chainPending, chainSummary, collapseRollovers } from './rollover';
import type { NameCasing } from './tidy';
import type { Bet } from './types';
import { figures, type Behind, type BehindLine } from './who';

export const LABEL_LINES = ['injury', 'coaching', 'bullshit', 'blowout'] as const;
export type LabelLine = (typeof LABEL_LINES)[number];

const FORESEEN = 'could see it coming';
const UNEXPECTED = 'unexpected';

/** `none`: what the line says with no bet: where the label is set. `parts`: in this order, then the ones he typed. */
export const LABEL_LINE: Record<LabelLine, { name: string; none: string; match: LabelMatch; parts: string[] }> = {
  injury: { name: 'Injury', none: "no bet labelled an injury yet (the Injury button in a row's T editor)", match: (label) => (isInjuryLabel(label) ? [] : null), parts: [] },
  coaching: { name: 'Coaching decision', none: `no bet labelled ${COACHING_LABEL} yet (the Label box in a row's T editor or the bet form)`, match: (label) => (normalize(label) === normalize(COACHING_LABEL) ? [] : null), parts: [] },
  bullshit: {
    name: 'Undeniable bullshit',
    none: "no bet labelled UNDENIABLE BULLSHIT yet (the Label box in a row's T editor or the bet form)",
    match: (label, reasons) => (isBullshitLabel(label) ? reasonsFor(label, reasons).map(shortOf) : null),
    parts: BULLSHIT_REASONS.map((r) => r.short),
  },
  blowout: {
    name: 'Blowout',
    none: `no bet labelled Blowout, or UNDENIABLE BULLSHIT with "${UNEXPECTED_BLOWOUT}", yet (the Label box in a row's T editor or the bet form)`,
    match: (label, reasons) => (isBlowoutLabel(label) ? [FORESEEN] : reasonsFor(label, reasons).includes(UNEXPECTED_BLOWOUT) ? [UNEXPECTED] : null),
    parts: [FORESEEN, UNEXPECTED],
  },
};

const shortOf = (reason: string) => BULLSHIT_REASONS.find((r) => r.text === reason)?.short ?? reason;

/** How the labelled bets of a row went together: pending while one is, or while a rollover they are all of still plays. */
function outcomeOf(row: LabelledRow, all: Bet[]): 'won' | 'lost' | 'pending' | 'even' {
  const chain = row.bets[0]!.rolloverId;
  if (chain && row.bets.every((b) => b.rolloverId === chain)) {
    const whole = all.filter((b) => b.rolloverId === chain);
    if (whole.length === row.bets.length && chainPending(chainSummary(whole, all).outcome)) return 'pending';
  }
  const only = row.bets.length === 1 ? row.bets[0]!.result : null;
  // a half result is neither, as everywhere
  return only === 'won' || only === 'lost' ? only : only === 'void' || only === 'half-won' || only === 'half-lost' ? 'even' : groupOutcome(row.bets);
}

export interface LabelSummary {
  bets: number;
  won: number;
  lost: number;
  pending: number;
  /** What each reason was on, only the ones there are. A bet with two is in both, and once in `bets`. */
  parts: { text: string; bets: number }[];
  /** What the labelled bets made: below 0, what they cost. */
  cost: number;
}

export function labelSummary(line: LabelLine, bets: Bet[], notes: DutchNotes = {}): LabelSummary {
  const { match, parts } = LABEL_LINE[line];
  const { rows } = labelTally(bets, notes, match);
  const how = rows.map((r) => outcomeOf(r, bets));
  const count = (o: string) => how.filter((x) => x === o).length;
  // one reason typed in two ways is one
  const typed = new Map(rows.flatMap((r) => [...r.says]).map((s) => [reasonKey(s), s]));
  for (const p of parts) typed.delete(reasonKey(p));
  return {
    bets: rows.length,
    won: count('won'),
    lost: count('lost'),
    pending: count('pending'),
    parts: [...parts, ...typed.values()].map((text) => ({ text, bets: rows.filter((r) => [...r.says].some((s) => reasonKey(s) === reasonKey(text))).length })).filter((p) => p.bets),
    cost: settledProfit(rows.flatMap((r) => r.bets)),
  };
}

/** The bets a line counts, for the popup behind its count: one line per row, newest first, adding up to its cost. */
export function behindLabel(line: LabelLine, bets: Bet[], notes: DutchNotes, names: NameCasing): Behind {
  const { rows } = labelTally(bets, notes, LABEL_LINE[line].match);
  const s = labelSummary(line, bets, notes);
  const settled = (of: Bet[]) => of.filter((b) => b.result !== 'pending');
  const lines = rows.reverse().map((r): BehindLine => {
    const id = r.key.slice(2);
    const dutch = r.key.startsWith('d:');
    const key = `${dutch ? 'dutch' : r.key.startsWith('r:') ? 'rollover' : 'bet'}:${id}`;
    const drawn = dutch ? r.bets : collapseRollovers(r.bets);
    const splits = dutch ? r.bets.filter((b) => b.dutchId === id) : drawn;
    return {
      ...pastBet([key, drawn], names),
      game: '',
      odds: 1 / (splits.length ? splits : drawn).reduce((n, b) => n + 1 / b.odds, 0),
      net: outcomeOf(r, bets) === 'pending' ? [] : netsOf(settled(r.bets)),
      stake: figures(collapseRollovers(r.bets), bets).money.map((m) => ({ money: m.money, amount: m.wagered })),
      ids: r.bets.map((b) => b.id),
      chains: [],
    };
  });
  const covered = rows.flatMap((r) => r.bets);
  const all = figures(collapseRollovers(covered), bets);
  const nets = netsOf(settled(covered));
  return {
    title: `${LABEL_LINE[line].name} · ${s.bets} ${s.bets === 1 ? 'bet' : 'bets'}`,
    lines,
    all: { ...all, bets: s.bets, settled: s.bets - s.pending, pending: s.pending, wins: s.won, losses: s.lost, winRate: s.won + s.lost ? s.won / (s.won + s.lost) : null, money: all.money.map((m) => ({ ...m, ...nets.find((n) => n.money === m.money) })) },
    stake: all.money.map((m) => ({ money: m.money, amount: m.wagered })),
  };
}
