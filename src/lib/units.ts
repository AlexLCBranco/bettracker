// BT-38: units. A stake can be typed as money ("100") or as units ("1u", "0,5u", "H$2u"); each money type has a fixed
// unit size set on the Bankroll page. A bet keeps its stake in money plus the unit size in force when it was placed,
// so changing the unit size later never rewrites old bets. The units view shows stakes and profit as "1u", "+0,45u".

import { MONEY, type Bet, type Cover, type Ladder, type Money } from './types';

export type UnitSizes = Record<Money, number | null>;
export const NO_UNITS: UnitSizes = { real: null, bonus: null, hypothetical: null };

export interface UnitSettings {
  unitSizes: UnitSizes;
  /** Money types whose "apply to older bets" offer was already made (answered either way). */
  offered: Money[];
}

const PREFIX: Record<string, Money> = { R: 'real', B: 'bonus', H: 'hypothetical' };
const SYMBOL: Record<Money, string> = { real: 'R$', bonus: 'B$', hypothetical: 'H$' };

export interface StakeText {
  /** The number typed (money, or units when `units`). */
  value: number;
  units: boolean;
  /** The money type a prefix picked ("H$"), if any. */
  money?: Money;
}

/** "150", "150,5", "R$ 150", "1u", "0,5u", "2.5U", "H$1u". Null for anything else ("25 pts", "u", "1uu"). */
export function parseStakeText(text: string): StakeText | null {
  const m = /^(?:([RHB])\$\s*)?(\d+(?:[.,]\d+)?|[.,]\d+)\s*(u)?$/i.exec(text.trim());
  if (!m) return null;
  const value = Number(m[2]!.replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  return { value, units: !!m[3], ...(m[1] ? { money: PREFIX[m[1].toUpperCase()]! } : {}) };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Units typed → money with the unit size of that money type; an error when that type has no unit size. */
export function unitsToMoney(units: number, money: Money, sizes: UnitSizes): { ok: true; amount: number } | { ok: false; error: string } {
  const size = sizes[money];
  if (!size) return { ok: false, error: `No unit size for ${SYMBOL[money]}: set it on the Bankroll page` };
  return { ok: true, amount: round2(units * size) };
}

/**
 * A typed stake read with the unit sizes: money as typed, or units converted. `money` is the money type in use (a
 * prefix overrides it). Null when the text is no stake at all.
 */
export function readStake(text: string, money: Money, sizes: UnitSizes): ({ ok: true; amount: number; money: Money; units: number | null } | { ok: false; error: string; money: Money }) | null {
  const s = parseStakeText(text);
  if (!s) return null;
  const m = s.money ?? money;
  if (!s.units) return { ok: true, amount: s.value, money: m, units: null };
  const r = unitsToMoney(s.value, m, sizes);
  return r.ok ? { ok: true, amount: r.amount, money: m, units: s.value } : { ok: false, error: r.error, money: m };
}

/** "1u", "0,45u", "+0,45u", "-1u", "12,3u": up to 2 decimals, trailing zeros dropped, comma decimals. */
export function formatUnits(n: number, signed = false): string {
  const r = round2(n);
  const abs = Math.abs(r).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  const sign = r < 0 ? '-' : signed && r > 0 ? '+' : '';
  return `${sign}${abs}u`;
}

/** An amount of a bet in units, by the unit size the bet was placed with; null when it has none. */
export const toUnits = (amount: number, unitSize: number | null | undefined): number | null => (unitSize && unitSize > 0 ? amount / unitSize : null);

/** The typing preview: "1,5u = H$ 150,00". */
export const previewText = (units: number, amount: number, money: Money, fmt: (n: number, m: Money) => string) => `${formatUnits(units)} = ${fmt(amount, money)}`;

/** Bets on one scale, for the units view: `per` of their amounts is 1u. */
export interface UnitBets<T = Bet> {
  bets: T[];
  per: number;
}

/** What 1u is when bets of different unit sizes are counted together: so large that rounding to cents rounds no unit. */
const MIXED = 1_000_000;

/**
 * BT-190: the bets as the units view counts them. The usual money functions (profit, summarize, breakdown) read `bets`,
 * and what they give is divided by `per` ONCE, at the end (`perUnit`), so a units total is the money total in units.
 * Bets of one unit size stay in their own money; of different sizes, each is put on one scale. Null when any bet has no
 * unit size or the bets mix money types (units of different types are never added together): the caller then shows money.
 */
export function asUnitBets<T extends Pick<Bet, 'stake' | 'cashout' | 'unitSize' | 'money' | 'toLadder' | 'fromWin' | 'waits' | 'ladder' | 'covered' | 'gave'>>(bets: T[]): UnitBets<T> | null {
  if (!bets.length) return null;
  const { money, unitSize: size } = bets[0]!;
  if (!size || bets.some((b) => !b.unitSize || b.money !== money)) return null;
  if (bets.every((b) => b.unitSize === size)) return { bets, per: size };
  const scaled = bets.map((b): T => {
    const k = MIXED / b.unitSize!;
    return {
      ...b,
      stake: b.stake * k,
      cashout: b.cashout == null ? null : b.cashout * k,
      ...(b.toLadder ? { toLadder: { ...b.toLadder, amount: b.toLadder.amount * k } } : {}),
      ...(b.fromWin ? { fromWin: b.fromWin * k } : {}),
      ...(b.waits ? { waits: b.waits * k } : {}),
      ...(b.covered ? { covered: b.covered * k } : {}),
      ...(b.gave ? { gave: { ...b.gave, amount: b.gave.amount * k } } : {}),
      ...(b.ladder ? { ladder: { ...scaleAdded(b.ladder, k), ...(b.ladder.goalAmount != null ? { goalAmount: b.ladder.goalAmount * k } : {}) } } : {}),
    };
  });
  return { bets: scaled, per: MIXED };
}

/** `o` with its amounts (`keys`) in units. Not rounded: `formatUnits` rounds what is shown. */
export function perUnit<T extends object>(o: T, per: number, keys: readonly (keyof T)[]): T {
  const out = { ...o };
  for (const k of keys) out[k] = ((o[k] as number) / per) as T[keyof T];
  return out;
}

/** BT-180: a ladder with the money added to it on another scale. Not rounded: there and back must give the same. */
const scaleAdded = (l: Ladder, k: number): Ladder => (l.added ? { ...l, added: l.added.map((a) => ({ ...a, amount: a.amount * k })) } : l);

/** BT-344: what covered a cash-out, on another scale. Not rounded, as above. */
const scaleCover = (c: Cover[], k: number): Cover[] => c.map((x) => ({ ...x, amount: x.amount * k }));

/** Valid stored unit sizes (above 0, or null). */
export function readUnitSizes(raw: unknown): UnitSizes {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...NO_UNITS };
  for (const m of MONEY) {
    const v = o[m];
    out[m] = typeof v === 'number' && Number.isFinite(v) && v > 0 ? round2(v) : null;
  }
  return out;
}


/** 2026-11-28: the typing preview of a hypothetical stake typed as money: "H$ 150,00 = 1,5u". */
export const moneyPreview = (amount: number, unitSize: number, money: Money, fmt: (n: number, m: Money) => string) => `${fmt(amount, money)} = ${formatUnits(amount / unitSize)}`;

/**
 * 2026-11-28: a hypothetical bet's money follows the current H$ unit size: its units (stake / the unit size it was
 * placed with) times today's 1u. Display only: the stored stake and unit size never change. Other bets, H$ bets
 * without a unit size, or no current H$ unit size: the bet as it is.
 */
export function atCurrentUnit<T extends Pick<Bet, 'money' | 'stake' | 'cashout' | 'unitSize' | 'cover'> & { ladder?: Ladder | null }>(b: T, current: number | null): T {
  if (b.money !== 'hypothetical' || !b.unitSize || !current || b.unitSize === current) return b;
  const k = current / b.unitSize;
  return { ...b, stake: round2(b.stake * k), cashout: b.cashout == null ? null : round2(b.cashout * k), unitSize: current, ...(b.cover ? { cover: scaleCover(b.cover, k) } : {}), ...(b.ladder?.added ? { ladder: scaleAdded(b.ladder, k) } : {}) };
}

/**
 * An edit typed against the shown bet (atCurrentUnit) turned back into the stored bet's scale, so a stake or cash-out
 * typed at today's 1u keeps its units. A patch that sets the unit size or the money type itself is kept as it is.
 */
export function toStoredPatch<P extends { stake?: number; cashout?: number | null; unitSize?: number | null; money?: Money; ladder?: Ladder | null; cover?: Cover[] | null }>(patch: P, stored: Pick<Bet, 'money' | 'unitSize'>, current: number | null): P {
  if (stored.money !== 'hypothetical' || !stored.unitSize || !current || stored.unitSize === current) return patch;
  if (patch.unitSize !== undefined || (patch.money !== undefined && patch.money !== stored.money)) return patch;
  const k = stored.unitSize / current;
  const out = { ...patch };
  if (out.stake !== undefined) out.stake = round2(out.stake * k);
  if (out.cashout != null) out.cashout = round2(out.cashout * k);
  if (out.cover) out.cover = scaleCover(out.cover, k);
  if (out.ladder?.added) out.ladder = scaleAdded(out.ladder, k);
  return out;
}

/**
 * BT-115: what a new dutch's total stake box starts with: one unit of its money ("1u", read like a typed "1u"), or
 * `fallback` when that money has no unit size.
 */
export const startStakeText = (money: Money, sizes: UnitSizes, fallback = ''): string => (sizes[money] ? '1u' : fallback);
