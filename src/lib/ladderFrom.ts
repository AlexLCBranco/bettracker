// BT-170: which bet started a ladder, in one line: "Started from: AD or Trae dutch · both won", and where it opens. Read
// from what the ladder keeps: the win its rungs carry (`Bet.source`, src/lib/ladderStart.ts), or the plain bets it was
// started from (`Ladder.from`). No record, or a bet deleted since: no line, never a guess.

import type { BetSource } from './betSource';
import { betLabel } from './dutch';
import type { DutchNotes } from './dutchNotes';
import { betWinOrigin, dutchOrigin, ladderSource, ppOf, ppWarning } from './ladderStart';
import type { PPBatch } from './pp';
import { chainOrder, chainSummary, type ChainOutcome } from './rollover';
import { tidyText, type NameCasing } from './tidy';
import type { Bet } from './types';

export interface StartedFrom {
  /** BT-249: the kind of start, in words: "Double dutch win", "Won bet", "Picked bets". */
  what: string;
  /** The name alone, without what it is: "AD or Trae". */
  title: string;
  /** "AD or Trae dutch", "PP 7, Batch 18/12", "Jokic 10+ ast". */
  name: string;
  /** "both won", "won", "cashed out". */
  how: string;
  /** Its row in the Bets log, and the bets on it; a PP has none: `path` is its batch's page. */
  row: { key: string; bets: Bet[] } | null;
  /** Its page, as an app path. */
  path: string;
  /** The win is gone since. */
  warning: string | null;
}

export interface FromInput {
  /** Every bet, or at least the ones ladders were started from. */
  bets: Bet[];
  batches?: PPBatch[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
}

const HOW: Record<Bet['result'], string> = { pending: 'pending', won: 'won', 'half-won': 'half won', lost: 'lost', 'half-lost': 'half lost', void: 'void', 'cash-out': 'cashed out' };
const CHAIN_HOW: Record<ChainOutcome, string> = { pending: 'pending', open: 'still open', won: 'won', lost: 'lost', even: 'even' };

/** How several bets ended together (a dutch's splits): "both won", "all 3 won", "1 of 2 won"; one word when none won. */
export function endedText(bets: Pick<Bet, 'result'>[]): string {
  if (bets.some((b) => b.result === 'pending')) return 'pending';
  const won = bets.filter((b) => b.result === 'won').length;
  if (bets.length === 1 || !won) return new Set(bets.map((b) => b.result)).size === 1 ? HOW[bets[0]!.result] : bets.some((b) => b.result === 'cash-out') ? 'cashed out' : 'not won';
  return won < bets.length ? `${won} of ${bets.length} won` : won === 2 ? 'both won' : `all ${won} won`;
}

/** The Bets page with a row (or one bet in it) selected, as an app path. */
export const rowPath = (key: string) => `/?sel=${encodeURIComponent(key)}`;

const inLog = (key: string, bets: Bet[]) => ({ row: { key, bets }, path: rowPath(key) });

const wonBet = (b: Bet) => (b.result === 'won' ? 'Won bet' : b.result === 'cash-out' ? 'Cashed-out bet' : 'Bet');

/** A ladder's bets, or what stands for them; `id`: to know a bet that is on it. */
type StartChain = (Pick<Bet, 'source' | 'ladder'> & { id?: string })[];

/** What started this ladder; null when it keeps no record of it, or that bet is gone. */
export function startedFrom(chain: StartChain, o: FromInput): StartedFrom | null {
  const { bets, batches = [], dutchNotes = {}, names } = o;
  const source: BetSource | null = ladderSource(chain);
  if (source?.kind === 'pp-win') {
    const pp = ppOf(source, batches);
    return pp && { what: 'Won PP', title: pp.name, name: pp.name, how: pp.view.result, row: null, path: `/pp/${pp.batch.id}?tab=tickets`, warning: ppWarning(pp.view) };
  }
  if (source?.kind === 'dutch-win') {
    const from = dutchOrigin(chain, bets, dutchNotes, names);
    const splits = from ? chainOrder(bets.filter((b) => b.dutchId === from.dutch)) : [];
    return from && { what: 'Double dutch win', title: from.name, name: called(from.name, 'dutch'), how: endedText(splits), ...inLog(`dutch:${from.dutch}`, splits), warning: from.warning };
  }
  if (source?.kind === 'bet-win') {
    const from = betWinOrigin(chain, bets, dutchNotes, names);
    if (!from) return null;
    const outcome = source.of === 'rollover' ? chainSummary(from.bets, bets).outcome : null;
    return { what: source.of === 'bet' ? wonBet(from.bets[0]!) : `Won ${source.of}`, title: from.name, name: source.of === 'bet' ? from.name : called(from.name, source.of), how: outcome ? CHAIN_HOW[outcome] : endedText(from.bets), ...inLog(from.key, from.bets), warning: from.warning };
  }
  const ids = chain.find((b) => b.ladder)?.ladder?.from ?? [];
  const own = ids.flatMap((id) => bets.find((b) => b.id === id) ?? []);
  if (!own.length) return null;
  const name = own.map((b) => tidyText(b.betText || betLabel(b), names) || 'a bet').join(' + ');
  // a bet that is on the ladder is its first rung; any other was only copied from
  const rung = chain.some((b) => b.id === own[0]!.id);
  const what = !rung ? (own.length > 1 ? 'Picked bets' : 'Picked bet') : wonBet(own[0]!);
  return { what, title: name, name, how: endedText(own), ...inLog(`bet:${own[0]!.id}`, own), warning: null };
}

/** BT-249: the same as the climb says it, the kind first: "Double dutch win: AD or Trae"; `from` null: a typed amount, which opens nothing. */
export function startLine(chain: StartChain, o: FromInput): { text: string; from: StartedFrom | null } | null {
  const from = startedFrom(chain, o);
  if (from) return { text: `${from.what}: ${from.title}${from.warning ? ` (${from.warning})` : ''}`, from };
  return !ladderSource(chain) && chain.some((b) => b.ladder?.anyAmount) ? { text: 'Any amount', from: null } : null;
}

/** "AD or Trae" → "AD or Trae dutch"; a name that says it already stays. */
const called = (name: string, what: string) => (new RegExp(`\\b${what}\\b`, 'i').test(name) ? name : `${name} ${what}`);
