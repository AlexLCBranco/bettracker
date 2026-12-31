// Planned picks in the bet form (apart from src/lib/ladderPlan.ts, which the server's checks read).

import { formatDate } from './dates';
import { emptyLeg, legsOdds, type BetForm } from './form';
import { planNote } from './ladderPlan';
import { formatOdds } from './money';
import type { PickAngle, PlannedPick } from './types';

/** Planned picks in the bet form: one is a solo, several a combination (its odds the legs multiplied, his to change). */
export function pickForm(picks: (PlannedPick & PickAngle)[], sport = ''): Partial<BetForm> {
  // a bet is over when its last game is
  const date = picks.map((p) => p.date).sort().at(-1);
  const note = planNote(picks);
  const day = { ...(date ? { gameDate: formatDate(date) } : {}), ...(note ? { preAnalysis: note } : {}) };
  if (picks.length === 1) {
    const p = picks[0]!;
    return { type: 'solo', selection: p.selection, betText: p.selection, ...(p.odds != null ? { odds: formatOdds(p.odds) } : {}), ...(p.game ? { game: p.game } : {}), ...(p.confidence ? { confidence: p.confidence } : {}), ...(p.spot ? { spot: p.spot } : {}), ...day };
  }
  const legs = picks.map((p) => ({ ...emptyLeg(sport), selection: p.selection, odds: formatOdds(p.odds), ...(p.spot ? { spot: p.spot } : {}) }));
  const odds = legsOdds(legs);
  // no text: the bet is named by its legs, also after one is changed in the form
  return { type: 'combination', legs, ...(odds != null ? { odds: String(odds) } : {}), ...day };
}
