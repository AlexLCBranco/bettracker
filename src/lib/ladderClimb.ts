// BT-213: "The climb" on the Ladders page: one ladder as steps toward its goal, and one sentence saying where it is. No
// money rule here: every amount is `chainSummary`'s, `ridesOn`'s or the goal bar's (src/lib/rollover.ts, src/lib/ladderBars.ts).

import { knownLegResults } from './actuals';
import { betLabel } from './dutch';
import { playerOf, rungNames } from './dutchName';
import type { DutchNotes } from './dutchNotes';
import { addedAt } from './ladderAdds';
import { hadItWon } from './ladderAfter';
import { goalBars } from './ladderBars';
import { isPlaying, type LadderItem } from './ladderLog';
import { profitMoney } from './money';
import { chainLegs, ladderOf, ladderProgress, ridesOn } from './rollover';
import { ownResult } from './rungParts';
import { legGames } from './table';
import { tidyText, type NameCasing } from './tidy';
import type { Bet, Money, Result } from './types';

export interface ClimbStep {
  /** 0 = the start (the first stake), then the rung's place. */
  rung: number;
  /** done: what rode after it; playing: what it pays if it wins; lost: 0; next: a rung only typed so far (BT-241). */
  kind: 'start' | 'done' | 'playing' | 'lost' | 'next';
  amount: number;
  money: Money;
  /** BT-180: the money that joined on this rung; on the last rung of a ladder waiting for its next one, what was added since too. */
  added: number;
  /** BT-274: on the lost rung, what the ladder would be at had it won; `splits`: what each side of a dutch would have paid. */
  woulda?: { amount: number; money: Money; splits: number[] };
}

export interface Climb {
  steps: ClimbStep[];
  /** The goal amount; null without one (a goal in rungs, from before v0.185.0, is no amount). */
  goal: { amount: number; money: Money } | null;
  /** What the drawing goes up to. */
  top: number;
}

/** The ladder the climb shows with none selected: the open one played last, else the last one finished. `items`: newest first. */
export const climbDefault = (items: LadderItem[]): LadderItem | undefined => items.find(isPlaying) ?? items[0];

/** `typed`: what the rung being typed would pay (src/lib/nextRung.ts): one more step, or the rung being played with those legs on it. */
export function ladderClimb({ bets, summary: s }: LadderItem, typed: { amount: number; money: Money } | null = null): Climb {
  const first = s.rungs[0]!;
  const steps: ClimbStep[] = [{ rung: 0, kind: 'start', amount: first.stake, money: first.money, added: 0 }];
  for (const [i, b] of s.rungs.entries()) {
    const kind = b.result === 'pending' ? 'playing' : b.result === 'lost' ? 'lost' : 'done';
    const after = ridesOn(b);
    const added = addedAt(s.rungs, i);
    // waiting for its next rung: what is in it now, the money added since too
    const now = s.outcome === 'open' && i === s.rungs.length - 1;
    steps.push({ rung: i + 1, kind, amount: kind === 'lost' ? 0 : now ? s.banked : after.amount, money: after.money, added: now ? added + s.waits : added });
    if (kind !== 'done') break;
  }
  const end = steps.at(-1)!;
  const woulda = end.kind === 'lost' ? hadItWon(bets) : null;
  if (woulda) end.woulda = { amount: woulda.amount, money: woulda.money, splits: woulda.splits.map((x) => x.amount) };
  if (typed && s.outcome === 'pending' && end.kind === 'playing') steps[steps.length - 1] = { ...end, ...typed };
  else if (typed && s.outcome === 'open') steps.push({ rung: s.rungs.length + 1, kind: 'next', added: 0, ...typed });
  const { goalAmount } = ladderOf(bets);
  const goal = goalAmount != null ? { amount: goalAmount, money: profitMoney(s.rungs.at(-1)!.money) } : null;
  return { steps, goal, top: Math.max(goal?.amount ?? 0, ...steps.map((x) => x.woulda?.amount ?? x.amount)) };
}

/** BT-248: a part of a rung's name; `tone` null: still to play, void, cashed out or half, or only a word between two picks. */
export interface NamePiece {
  text: string;
  tone: 'won' | 'lost' | null;
}

const toneOf = (r: Result): NamePiece['tone'] => (r === 'won' || r === 'lost' ? r : null);

/** Where `text` stands in `name` as whole words, off the places taken; -1 when it does not. */
function findPick(name: string, text: string, taken: [number, number][]): number {
  const [all, one] = [name.toLowerCase(), text.toLowerCase()];
  const inWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
  for (let i = one ? all.indexOf(one) : -1; i >= 0; i = all.indexOf(one, i + 1)) {
    const end = i + one.length;
    if (!(inWord(all[i - 1]) && inWord(one[0])) && !(inWord(all[end]) && inWord(one.at(-1))) && taken.every(([a, b]) => end <= a || i >= b)) return i;
  }
  return -1;
}

/** A rung's name with each of its picks in the tone of its own result; one that names none of them (a typed name) has the rung's. */
function namePieces(name: string, bets: Bet[], rung: Bet, names?: NameCasing): NamePiece[] {
  const picks = bets.flatMap((b) => {
    const known = knownLegResults(b, bets);
    if (b.type === 'combination' && b.legs.length > 1) return b.legs.map((l, i) => ({ text: l.selection, tone: toneOf(known[i]!) }));
    return bets.length > 1 ? [{ text: b.betText || betLabel(b), tone: toneOf(ownResult(b, bets)) }] : [];
  });
  const taken: [number, number][] = [];
  const at: { from: number; to: number; tone: NamePiece['tone'] }[] = [];
  let missed = false;
  const seen = new Set<string>();
  for (const { text, tone } of picks) {
    const said = tidyText(text.replace(/\s+/g, ' ').trim(), names);
    // a dutch on one player says the player once: "Acuff 30 pts or 10 ass"
    const found = [said, playerOf(said)?.rest ?? ''].map((t) => ({ t, i: findPick(name, t, taken) })).find((x) => x.i >= 0);
    if (!found) {
      // a leg every split shares is said once
      if (!seen.has(said.toLowerCase())) missed = true;
      continue;
    }
    seen.add(said.toLowerCase());
    const to = found.i + found.t.length;
    taken.push([found.i, to]);
    at.push({ from: found.i, to, tone });
  }
  if (!at.length) return [{ text: name, tone: toneOf(rung.result) }];
  // all of them the same: the words between them too
  if (!missed && at.every((x) => x.tone === at[0]!.tone)) return [{ text: name, tone: at[0]!.tone }];
  const out: NamePiece[] = [];
  let end = 0;
  for (const x of at.sort((a, b) => a.from - b.from)) {
    if (x.from > end) out.push({ text: name.slice(end, x.from), tone: null });
    out.push({ text: name.slice(x.from, x.to), tone: x.tone });
    end = x.to;
  }
  if (end < name.length) out.push({ text: name.slice(end), tone: null });
  return out;
}

/** What a step says of its rung, and the row it opens. */
export interface StepName {
  /** The rung's picks; a dutch rung: its name. */
  name: string;
  /** BT-248: the name cut where its picks are, each with its own result: joined, they are the name. */
  pieces: NamePiece[];
  /** "Spurs @ Knicks"; football "Flamengo x Palmeiras"; several joined by " · "; '' when none was entered. */
  game: string;
  /** Its row in the Bets log: a dutch rung's first split. */
  key: string;
}

/** BT-230: one per rung, in order (a step's `rung` − 1). */
export const stepNames = ({ summary: s }: LadderItem, notes: DutchNotes = {}, names?: NameCasing): StepName[] => {
  const said = rungNames(s.bets, notes, names);
  return chainLegs(s.bets).map((leg, i) => ({ name: said[i]!, pieces: namePieces(said[i]!, leg, s.rungs[i]!, names), game: legGames(leg.flatMap((b) => b.legs), names).join(' · '), key: `bet:${leg[0]!.id}` }));
};

/** "Rung 2 of a ladder to H$ 20.000,00: H$ 6.407,56 riding, 32% of the way." */
export function climbText({ bets, summary: s }: LadderItem, money: (n: number, m: Money) => string): string {
  const p = ladderProgress(bets);
  const bars = goalBars(bets);
  const bar = bars.find((b) => b.kind === 'amount') ?? bars[0];
  const ladder = !bar ? 'a ladder with no goal' : `a ladder to ${bar.kind === 'amount' ? money(bar.goal, bar.money) : `${bar.goal} rungs`}`;
  const way = !bar ? '' : bar.state === 'reached' ? ', goal reached' : `, ${bar.percent}% of the way`;
  if (s.outcome === 'lost') {
    const at = s.rungs.findIndex((b) => b.result === 'lost');
    const b = s.rungs[at]!;
    const woulda = hadItWon(bets);
    return `Lost on rung ${at + 1} of ${ladder}: ${money(b.stake, b.money)} was riding${way}.${woulda ? ` Had it won: ${money(woulda.amount, woulda.money)}.` : ''}`;
  }
  const amount = money(p.amount, p.money);
  if (s.outcome === 'pending') return `Rung ${p.rung} of ${ladder}: ${amount} riding${way}.${s.waits ? ` ${money(s.waits, p.money)} more waits for rung ${p.rung + 1}.` : ''}`;
  if (s.outcome === 'open') return `Waiting for rung ${p.rung} of ${ladder}: ${amount} riding${way}.`;
  return `Ended after rung ${p.rung} of ${ladder}: ${amount} out${way}.`;
}
