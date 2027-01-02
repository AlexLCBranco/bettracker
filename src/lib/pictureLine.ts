// BT-381: the one line under the title of a copied Analytics picture: which bets its numbers are of.

import { formatDate } from './dates';
import { periodRange, type Period } from './period';
import { MONEY_SCOPE_LABEL } from './scope';
import { SITUATION_VIEW_LABEL, type SituationView } from './situation';
import type { MoneyScope } from './money';

export interface InForce {
  money: MoneyScope;
  period: Period;
  situation: SituationView;
  today: string;
}

const PERIOD_WORDS: Record<Period, string> = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', month: 'This month', all: 'All time' };

/** The period in words, with its dates: a picture is read on another day. */
export function periodWords(period: Period, today: string): string {
  const { from, to } = periodRange(period, today);
  if (!from) return PERIOD_WORDS[period];
  return `${PERIOD_WORDS[period]} (${from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`})`;
}

/** `also`: the section's own switches, as they say it; an empty one is left out. */
export const pictureLine = (f: InForce, also: (string | false | null | undefined)[] = []): string =>
  [f.money === 'both' ? 'All money' : MONEY_SCOPE_LABEL[f.money], periodWords(f.period, f.today), f.situation !== 'all' && `${SITUATION_VIEW_LABEL[f.situation]} bets only`, ...also].filter(Boolean).join(' · ');
