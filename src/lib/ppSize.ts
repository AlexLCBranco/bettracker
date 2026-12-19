// BT-133: a PP batch's size says what its stakes are set by. Micro is the book's lowest bet, a hard minimum; Small, Medium
// and Big are the average stake; Custom is a typed minimum. Also the lowest bet of each book, 0.50 until he sets another.

import { normalize } from './normalize';

/** The sizes, in the order shown: a new one, or another amount, is one line here. A number is the average stake. */
export const PP_SIZES = [
  { id: 'micro', name: 'Micro', amount: 'lowest' },
  { id: 'small', name: 'Small', amount: 1 },
  { id: 'medium', name: 'Medium', amount: 2 },
  { id: 'big', name: 'Big', amount: 5 },
  { id: 'custom', name: 'Custom', amount: 'typed' },
] as const;

export type PPSize = (typeof PP_SIZES)[number]['id'];

export const isPPSize = (v: unknown): v is PPSize => PP_SIZES.some((x) => x.id === v);
const sizeInfo = (size: PPSize) => PP_SIZES.find((x) => x.id === size)!;

/** The lowest bet most books take. */
export const DEFAULT_LOWEST = 0.5;

/** What a batch's stakes are set by. `size` and `lowest` are absent on batches from before sizes. */
export interface Sized {
  stake: number;
  size?: PPSize;
  lowest?: number;
}

/** A batch's size. From before sizes: a minimum of exactly 0.50 is Micro, any other amount (a minimum too) Custom. */
export const sizeOf = (b: Sized): PPSize => b.size ?? (b.stake === DEFAULT_LOWEST ? 'micro' : 'custom');

/** The label by a batch's name; '' for Custom, which shows none. */
export const sizeLabel = (b: Sized): string => (sizeOf(b) === 'custom' ? '' : sizeInfo(sizeOf(b)).name);

/** The amount a size puts in the stake box, at a book whose lowest bet is `lowest`; null for Custom (typed). */
export function sizeAmount(size: PPSize, lowest: number): number | null {
  const { amount } = sizeInfo(size);
  return amount === 'lowest' ? lowest : amount === 'typed' ? null : amount;
}

/** Is the size's amount the average PP's stake, or the minimum (the longest PP's)? */
export const isAverage = (size: PPSize): boolean => typeof sizeInfo(size).amount === 'number';
export const stakeLabel = (size: PPSize) => `${isAverage(size) ? 'Average' : 'Minimum'} stake per PP`;

/** The lowest bet of the books where it is not 0.50, by bookKey. */
export type LowestBets = Record<string, number>;

/** However the book's name is typed: capitals, accents and spaces do not matter. */
export const bookKey = (book: string) => normalize(book).replace(/\s+/g, '');

const toAmount = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.round(v * 100) > 0 ? Math.round(v * 100) / 100 : null);

export const lowestAt = (all: LowestBets, book: string): number => (Object.hasOwn(all, bookKey(book)) ? all[bookKey(book)]! : DEFAULT_LOWEST);

/** The map with one book's lowest bet set (0.50 drops its entry); the same map when there is no book or no amount. */
export function withLowest(all: LowestBets, book: string, amount: number): LowestBets {
  const key = bookKey(book);
  const n = toAmount(amount);
  if (!key || n == null) return all;
  const { [key]: _before, ...rest } = all;
  void _before;
  return n === DEFAULT_LOWEST ? rest : { ...rest, [key]: n };
}

/** A stored or imported map, cleaned: only books with an amount above 0 that is not 0.50. */
export function readLowestBets(raw: unknown): LowestBets {
  const out: LowestBets = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const key = bookKey(k).slice(0, 200);
    const n = toAmount(v);
    if (key && n != null && n !== DEFAULT_LOWEST) out[key] = n;
  }
  return out;
}
