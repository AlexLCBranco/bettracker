// BT-135: "Reset results": every settled leg of a batch back to pending, and the same legs put back by one undo. What
// follows from results (PPs, totals, stats, bankroll) follows by itself. A swap, a leg left out of a PP and a PP's own
// prices are not results (BT-130): they live on the PPs, which a reset never touches.

import { withVoidParts, type PPLeg } from './pp';

const hasVoidPart = (l: PPLeg) => l.parts.some((x) => x.void);

/** What a reset would clear; `settled` 0: there is nothing to reset. `parts`: combos still pending with some parts void. */
export function resetCounts(legs: PPLeg[]) {
  const n = (r: PPLeg['result']) => legs.filter((l) => l.result === r).length;
  const [won, lost, voided] = [n('won'), n('lost'), n('void')];
  return { settled: won + lost + voided, won, lost, void: voided, parts: legs.filter((l) => l.result === 'pending' && hasVoidPart(l)).length };
}

/** "Put 14 settled legs back to pending? 9 won, 4 lost, 1 void." */
export function resetQuestion(legs: PPLeg[]): string {
  const c = resetCounts(legs);
  const each = (['won', 'lost', 'void'] as const).filter((r) => c[r]).map((r) => `${c[r]} ${r}`);
  const parts = c.parts ? ` The void parts of ${c.parts} pending ${c.parts === 1 ? 'combo' : 'combos'} count again too.` : '';
  return `Put ${c.settled} settled ${c.settled === 1 ? 'leg' : 'legs'} back to pending? ${each.join(', ')}.${parts}`;
}

/** Every settled leg pending, its "actual" gone; a combo's void parts count again at its full price. Nothing else changes. */
export const resetLegs = (legs: PPLeg[]): PPLeg[] =>
  legs.map((l) => {
    const whole = hasVoidPart(l) ? withVoidParts(l, []) : l;
    return l.result === 'pending' ? whole : { ...whole, result: 'pending', actual: '' };
  });

/** Undoes a reset: each leg's result, "actual" and void parts as in `before`. Legs edited or removed since stay so. */
export function undoReset(legs: PPLeg[], before: PPLeg[]): PPLeg[] {
  const was = new Map(before.map((l) => [l.id, l]));
  return legs.map((l) => {
    const old = was.get(l.id);
    if (!old || (old.result === 'pending' && !hasVoidPart(old))) return l;
    const sameParts = l.parts.length === old.parts.length && l.parts.every((x, i) => x.selection === old.parts[i]!.selection);
    const back = hasVoidPart(old) && sameParts ? withVoidParts(l, old.parts.map((x) => !!x.void), old.odds) : l;
    return { ...back, result: old.result, actual: old.result === 'pending' ? l.actual : old.actual };
  });
}
