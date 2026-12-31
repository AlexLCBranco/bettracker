'use client';

// BT-134: a batch paid with a bonus, topped up with his own money: the two amounts (New batch form and Build's Scheme
// step), the ways to use them side by side, the warnings, and in Place what is left of each.

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { bookBalance, type BookBalance } from '@/lib/bankroll';
import { formatDayMonth } from '@/lib/dates';
import { formatMoney, MONEY_SYMBOL, parseNumber } from '@/lib/money';
import { missionOfBatch } from '@/lib/missionBonus';
import { isMixed, type BatchInput, type PPBatch } from '@/lib/pp';
import { bonusWarning, placedSoFar } from '@/lib/ppBonus';
import type { PPScheme } from '@/lib/ppBuilder';
import { bonusOffers, MOST_PPS, type Offer, type Offers } from '@/lib/ppOffers';
import type { Money } from '@/lib/types';
import { ceilingText, parseCeiling } from './Ceiling';

/** The money a batch's bonus is written in: B$, or H$ in a rehearsal. */
export const bonusMoney = (batch: Pick<PPBatch, 'money'>): Money => (batch.money === 'real' ? 'bonus' : batch.money);

/** What he'd add: 0 or more, empty is 0; null when it is not an amount. */
export function parseOwn(text: string): number | null {
  if (!text.trim()) return 0;
  const n = parseNumber(text);
  return n == null ? null : Math.round(n * 100) / 100;
}

/** The bonus balance at a book a batch is paid from. An H$ batch: only once it is on a mission's hypothetical bonus (`tied`, BT-354), else it is a rehearsal. */
export function useBonusAt(book: string, money: Money, tied = false): BookBalance | null {
  const { bankroll } = useApp();
  if (!book.trim() || (money === 'hypothetical' && !tied)) return null;
  return bookBalance(bankroll, money === 'hypothetical' ? 'hypoBonus' : 'bonus', book);
}

interface FieldProps {
  money: Money;
  bonus: string;
  own: string;
  onBonus(t: string): void;
  onOwn(t: string): void;
  /** Leaving a box, or Enter in it. */
  onDone?(): void;
  /** Puts the book's bonus balance in the box. */
  onUse(amount: number): void;
  at: BookBalance | null;
  locked?: boolean;
}

export function BonusField({ money, bonus, own, onBonus, onOwn, onDone, onUse, at, locked }: FieldProps) {
  if (money === 'bonus')
    return (
      <p className="flex min-h-9 items-center text-xs text-zinc-500" data-testid="bonus-field">
        All of it on a bonus. To add your own money to one, pick Real and type the bonus.
      </p>
    );
  const box = (label: string, value: string, set: (t: string) => void, title: string, symbol: string, placeholder: string) => (
    <label className="flex items-center gap-1.5" title={title}>
      {label}
      <span className="text-xs text-zinc-500">{symbol}</span>
      <input
        className="field w-24 tabular-nums"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        disabled={locked}
        aria-label={label}
        onChange={(e) => set(e.target.value)}
        onBlur={onDone}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onDone) onDone();
        }}
      />
    </label>
  );
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-300" data-testid="bonus-field">
      {box('Bonus', bonus, onBonus, 'The bonus you have for this batch. Empty: none.', MONEY_SYMBOL[bonusMoney({ money })], 'none')}
      {bonus.trim() !== '' && box("I'd add up to", own, onOwn, 'The most of your own money the batch may cost, on top of the bonus', MONEY_SYMBOL[money], '0,00')}
      {at && at.balance > 0 && !locked && parseCeiling(bonus) !== at.balance && (
        <button type="button" className="chip" data-testid="use-bonus" onClick={() => onUse(at.balance)}>
          Use the {formatMoney(at.balance, at.money)} at {at.book}
          {at.nextExpiry && ` (${formatMoney(at.nextExpiry.amount, at.money)} expires ${formatDayMonth(at.nextExpiry.date)})`}
        </button>
      )}
      {locked && <span className="text-xs text-zinc-500">PPs are placed: these stay as they are.</span>}
    </div>
  );
}

/** The bonus's own conditions, in his words; shown again in Place. Saved on leaving the box when `onDone` is given. */
export function BonusNoteField({ value, onChange, onDone }: { value: string; onChange(t: string): void; onDone?(): void }) {
  return (
    <label className="flex min-h-9 min-w-0 flex-1 basis-72 items-center gap-1.5 text-sm text-zinc-300">
      <span className="whitespace-nowrap">The bonus&apos;s conditions</span>
      <input className="field min-w-0" maxLength={300} value={value} placeholder="optional: minimum odds 3, at least 4 legs, one bet..." onChange={(e) => onChange(e.target.value)} onBlur={onDone} onKeyDown={(e) => e.key === 'Enter' && onDone?.()} />
    </label>
  );
}

export interface BonusEdit {
  bonusText: string;
  ownText: string;
  noteText: string;
  /** What counts now: as typed, also before it is saved. */
  value: number | null;
  own: number;
  /** Something typed in one of the two boxes that is not an amount. */
  missing: boolean;
  locked: boolean;
  typeBonus(t: string): void;
  typeOwn(t: string): void;
  typeNote(t: string): void;
  use(amount: number): void;
  done(): void;
}

/** The batch's bonus while it is being changed in Build: it counts as it is typed and is saved on leaving the box. Fixed once a PP is placed. */
export function useBonus(batch: PPBatch, save: (p: Partial<BatchInput>) => unknown): BonusEdit {
  const [bonusDraft, setBonusDraft] = useState<string | null>(null);
  const [ownDraft, setOwnDraft] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const allBonus = batch.money === 'bonus';
  const saved = allBonus ? null : (batch.bonus ?? null);
  const bonusText = allBonus ? '' : (bonusDraft ?? (saved != null ? ceilingText(saved) : ''));
  // a ceiling the batch already had is what he'd add
  const ownText = ownDraft ?? ceilingText(batch.ceiling ?? 0);
  const value = parseCeiling(bonusText);
  const own = parseOwn(ownText);
  const missing = bonusText.trim() !== '' && (value == null || own == null);
  const put = (bonus: number | null, ceiling: number | null) => {
    setBonusDraft(null);
    setOwnDraft(null);
    if (bonus !== saved || (bonus != null && ceiling !== (batch.ceiling ?? null))) void save({ bonus, ceiling });
  };
  return {
    bonusText,
    ownText,
    noteText: noteDraft ?? batch.bonusNote ?? '',
    value,
    own: own ?? 0,
    missing,
    locked: batch.tickets.some((t) => t.placed),
    typeBonus: setBonusDraft,
    typeOwn: setOwnDraft,
    typeNote: setNoteDraft,
    use: (amount) => put(amount, own ?? 0),
    done: () => {
      if (noteDraft != null) {
        setNoteDraft(null);
        if (noteDraft.trim() !== (batch.bonusNote ?? '')) void save({ bonusNote: noteDraft.trim() });
      }
      if ((bonusDraft == null && ownDraft == null) || missing) return;
      if (value == null) put(null, null);
      else put(value, own);
    },
  };
}

/** The bonus typed is more than there is at the book, or it expires before a game of a PP on it. Never a block. */
export function BonusWarnings({ batch }: { batch: PPBatch }) {
  const { missions, batches } = useApp();
  const at = useBonusAt(batch.book, batch.money, !!missionOfBatch(batch, missions, batches));
  const w = bonusWarning(batch, at);
  if (!w.short && !w.expires) return null;
  return (
    <div className="space-y-0.5 text-xs text-amber-300" data-testid="bonus-warning">
      {w.short && (
        <p>
          ⚠ The bonus balance at {at!.book} is {formatMoney(w.short.have, at!.money)}: {formatMoney(w.short.by, at!.money)} less than the bonus typed.
        </p>
      )}
      {w.expires && (
        <p>
          ⚠ {formatMoney(w.expires.amount, at!.money)} of the bonus expires {formatDayMonth(w.expires.date)}, before {w.expires.leg || 'a leg'} on {formatDayMonth(w.expires.day)}.
        </p>
      )}
    </div>
  );
}

const TITLE: Record<Offer['kind'], string> = { bonus: 'Bonus only', least: 'Bonus + a little', most: "Bonus + most of what you'd add" };

/** Up to three ways to use the bonus, side by side; one tap takes one. `batch`: with the amounts as typed. */
export function BonusOffers({ batch, s, setS }: { batch: PPBatch; s: PPScheme; setS(f: (x: PPScheme) => PPScheme): void }) {
  // the number of PPs, the seed and the shots planned are what an offer sets: they never change the offers
  const key = useMemo(() => {
    const { tiers, stake, size, lowest, ceiling, bonus, money } = batch;
    const legs = batch.legs.map((l) => ({ ...l, result: 'pending' as const, actual: '', note: '' }));
    return JSON.stringify({ pool: { legs, tiers, stake, size, lowest, ceiling, bonus, money }, s: { ...s, count: 1, seed: 1, plannedShots: null, shotCount: 0 } });
  }, [batch, s]);
  const [found, setFound] = useState<{ key: string; offers: Offers } | null>(null);
  // a few dozen draws: worked out once the typing stops, not on every key
  useEffect(() => {
    const t = setTimeout(() => {
      const x = JSON.parse(key) as { pool: Parameters<typeof bonusOffers>[0]; s: PPScheme };
      setFound({ key, offers: bonusOffers(x.pool, x.s) });
    }, 200);
    return () => clearTimeout(t);
  }, [key]);
  if (batch.bonus == null) return null;
  if (!found || found.key !== key) return <p className="text-sm text-zinc-500">Working out what the bonus pays for...</p>;
  const { list, missing, tooSmall } = found.offers;
  const f = (n: number) => formatMoney(n, batch.money);
  const b = (n: number) => formatMoney(n, bonusMoney(batch));
  const shot = batch.tiers.at(-1)?.name ?? 'PP shot';
  const legs = (n: number, what: string, find: number) => (
    <span>
      {n} {what}
      {n === 1 ? '' : 's'}
      {find > 0 && <b className="font-semibold text-amber-300"> ({find} still to find)</b>}
    </span>
  );
  if (!list.length)
    return (
      <p className="text-sm text-amber-300" data-testid="no-offers">
        {!batch.legs.length ? (
          <>Add the legs first: which batches the bonus pays for follows from them.</>
        ) : tooSmall ? (
          <>The bonus pays for no PP: any one of them costs more than {b(batch.bonus)}.</>
        ) : missing ? (
          <>
            Nothing fits: the smallest batch that works with these legs is {missing.count} PP{missing.count === 1 ? '' : 's'}. Add {f(missing.add)} more
            {missing.pays > 0 && `, or take legs out so that ${missing.count - missing.pays} fewer PPs work`}.
          </>
        ) : (
          <>No number of PPs works with these legs: some PP always ends under the minimum odds {s.bandMin}, or they do not split evenly.</>
        )}
      </p>
    );
  return (
    <div className="grid gap-2 md:grid-cols-3" data-testid="bonus-offers" role="group" aria-label="Ways to use the bonus">
      {list.map((o) => {
        const taken = s.count === o.count && s.seed === o.seed;
        return (
          <button
            key={o.kind}
            type="button"
            className={`rounded-md border px-3 py-2 text-left text-xs text-zinc-300 hover:border-zinc-500 ${taken ? 'border-emerald-500 bg-emerald-500/10' : 'border-zinc-700 bg-zinc-900/60'}`}
            aria-pressed={taken}
            data-testid="bonus-offer"
            data-kind={o.kind}
            data-count={o.count}
            onClick={() => setS((x) => ({ ...x, count: o.count, seed: o.seed, plannedShots: o.shotsToFind ? o.shots : null }))}
          >
            <span className="block text-[11px] text-zinc-500">{TITLE[o.kind]}</span>
            <span className="block text-sm font-semibold text-zinc-100">
              {o.count} PPs · {f(o.total)}
            </span>
            <span className={`block ${MONEY_TEXT[bonusMoney(batch)]}`}>
              {o.own === 0 ? 'all bonus' : `bonus ${b(o.bonusUsed)}`}, {b(o.bonusLeft)} left over
            </span>
            <span className="block font-semibold text-zinc-100">you add {f(o.own)}</span>
            <span className="block">one win pays about {f(o.win)}</span>
            <span className="block text-zinc-400">
              {o.shots > 0 && legs(o.shots, shot, o.shotsToFind)}
              {o.shots > 0 && o.majors > 0 && ' · '}
              {o.majors > 0 && legs(o.majors, 'Major', o.majorsToFind)}
            </span>
            {o.count === MOST_PPS && <span className="block text-zinc-500">{MOST_PPS} PPs is as far as this looks</span>}
          </button>
        );
      })}
    </div>
  );
}

/** In Place: the bonus left and his own money so far, counting the PPs ticked, and the book's conditions. */
export function PlaceMoney({ batch }: { batch: PPBatch }) {
  const mixed = isMixed(batch);
  if (!mixed && !batch.bonusNote) return null;
  const { bonus, left, own } = placedSoFar(batch);
  const b = (n: number) => formatMoney(n, bonusMoney(batch));
  return (
    <div className="space-y-1 text-xs text-zinc-400">
      {mixed && (
        <p className="flex flex-wrap gap-x-4" data-testid="place-money">
          {left == null ? (
            <span>
              Bonus so far <b className={MONEY_TEXT.bonus}>{b(bonus)}</b>
            </span>
          ) : (
            <span>
              Bonus left{' '}
              <b className={MONEY_TEXT.bonus} data-testid="bonus-left">
                {b(left)}
              </b>
              {left < 0 && <span className="text-amber-300"> ⚠ more than the bonus typed</span>}
            </span>
          )}
          <span>
            Yours so far{' '}
            <b className="text-zinc-100" data-testid="yours-so-far">
              {formatMoney(own, batch.money)}
            </b>
          </span>
        </p>
      )}
      {batch.bonusNote && (
        <p data-testid="bonus-note">
          The bonus&apos;s conditions: <span className="text-amber-200 [overflow-wrap:anywhere]">{batch.bonusNote}</span>
        </p>
      )}
    </div>
  );
}
