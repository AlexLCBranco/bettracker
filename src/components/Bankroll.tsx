'use client';

// BT-33: the bankroll in the top bar, the insert / take out money form, and the balance hint on the bet form.

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { balanceOf, bookConversion, heldFor, HYPO_BONUS, MONEY_LABEL, type BookBalance, type EntryInput, type TypeBalance } from '@/lib/bankroll';
import { formatDate, formatDayMonth, parseDateInput, todayISO } from '@/lib/dates';
import { formatMoney, parseNumber } from '@/lib/money';
import { formatPercent } from '@/lib/stats';
import { MONEY, type Money } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { DateField } from './DateField';
import { MONEY_TEXT } from './moneyStyle';

const LAST_TYPE = 'bettracker:insert-money-type';

/**
 * The figures in the top bar: R$, Bonus and, when Settings shows it (BT-355), H$, each across books, with the amount in pending bets under it. BT-55:
 * `tile` draws them larger, inside the Bets page's Bankroll tile.
 */
export function BankrollBar({ tile = false }: { tile?: boolean }) {
  const { bankroll, loaded, openMoney } = useApp();
  const shown = useWallet();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  if (!loaded) return null;
  return (
    <div ref={box} className={`relative ${tile ? '' : 'slim:order-4'}`}>
      <button
        className={tile ? 'flex items-start gap-5 rounded-md text-left hover:bg-zinc-900' : 'flex items-start gap-3 rounded-md border border-zinc-800 px-2 py-0.5 text-left hover:border-zinc-600'}
        aria-label="Bankroll"
        aria-expanded={open}
        title="Bankroll: what you have now, per money type (click for books)"
        onClick={() => setOpen((o) => !o)}
        data-testid="bankroll"
      >
        {shown.map((m) => (
          <Figure key={m} t={bankroll[m]} bar={!tile} bonus={m === 'hypothetical' ? bankroll.hypoBonus : undefined} big={tile} />
        ))}
      </button>
      {open && (
        <div role="dialog" aria-label="Bankroll by book" className={`absolute ${tile ? 'left-0' : 'right-0 half:left-0 half:right-auto slim:left-auto slim:right-0'} top-full z-40 mt-1 w-[460px] max-w-[calc(100vw-1rem)] rounded-md border border-zinc-700 bg-zinc-900 p-3 text-xs shadow-xl`} data-testid="bankroll-panel">
          <Breakdown />
          <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-2">
            <Link href="/bankroll" className="text-zinc-400 hover:text-white" onClick={() => setOpen(false)}>
              All entries →
            </Link>
            <button
              className="btn btn-primary text-xs"
              onClick={() => {
                setOpen(false);
                openMoney();
              }}
              title="Insert money (M)"
            >
              Insert money
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The columns of the wallet box: BT-355: H$ only once Settings shows it. */
function useWallet(): readonly Money[] {
  const { appSettings } = useApp();
  return appSettings.hypoWallet ? MONEY : MONEY.filter((m) => m !== 'hypothetical');
}

/** BT-225: false while no column of the box has an amount: the Bets page then draws no Bankroll tile (Settings, M and the other pages' top bar still lead to it). */
export function useBankrollSet(): boolean {
  const { bankroll, loaded } = useApp();
  const shown = useWallet();
  return loaded && shown.some((m) => bankroll[m].total != null || (m === 'hypothetical' && bankroll.hypoBonus.total != null));
}

const SHORT: Record<Money, string> = { real: 'R$', bonus: 'Bonus', hypothetical: 'H$' };

/** `bonus`: BT-354: hypothetical bonus, a line of its own under the H$: never added to it. */
function Figure({ t, bonus, big = false, bar }: { t: TypeBalance; bonus?: TypeBalance; big?: boolean; /** BT-351: in the top bar: only the amount in half a screen, real money alone in the smallest half; the list under it has the rest. */ bar?: boolean }) {
  return (
    <span className={`flex flex-col leading-tight ${bar && t.money !== 'real' ? 'slim:hidden' : ''}`} data-testid={`bankroll-${t.money}`}>
      <span className="text-[10px] text-zinc-500">{SHORT[t.money]}</span>
      <span className={`whitespace-nowrap ${big ? 'text-2xl font-bold' : 'text-xs font-semibold'} tabular-nums ${t.total == null ? 'text-zinc-500' : MONEY_TEXT[t.money] || (t.total < 0 ? 'text-red-400' : 'text-zinc-100')}`} data-testid={`bankroll-${t.money}-total`}>
        {t.total == null ? '-' : formatMoney(t.total, t.money)}
      </span>
      {bonus?.total != null && (
        <span className={`whitespace-nowrap ${big ? 'text-sm font-semibold' : 'text-[10px]'} tabular-nums ${bonus.total < 0 ? 'text-red-400' : MONEY_TEXT[bonus.money]}`} data-testid="bankroll-hypo-bonus" title={`${HYPO_BONUS}: what your hypothetical missions paid${bonus.pending > 0 ? ` (${formatMoney(bonus.pending, bonus.money)} more is in pending bets)` : ''}`}>
          {formatMoney(bonus.total, bonus.money)} bonus
        </span>
      )}
      {t.pending > 0 && (
        <span className={`whitespace-nowrap text-[10px] tabular-nums text-zinc-500 ${bar ? 'half:hidden' : ''}`} data-testid={`bankroll-${t.money}-pending`} title="In pending bets, and in ladders waiting for their first bet">
          {formatMoney(t.pending, t.money)} pending
        </span>
      )}
    </span>
  );
}

/** Per type and book: balance, pending, nearest bonus expiry, expired unused, bonus converted; books needing a start. */
export function Breakdown({ testId = 'bankroll-books' }: { testId?: string }) {
  const { bankroll, bets, openMoney } = useApp();
  return (
    <div className="space-y-3">
      {MONEY.map((m) => {
        const t = bankroll[m];
        const bonus = m === 'hypothetical' && bankroll.hypoBonus.total != null ? bankroll.hypoBonus : null;
        return (
          <section key={m} data-testid={`${testId}-${m}`}>
            <h3 className={`mb-1 font-semibold ${MONEY_TEXT[m] || 'text-zinc-200'}`}>
              {MONEY_LABEL[m]} {t.total != null && <span className="font-normal tabular-nums">· {formatMoney(t.total, m)}</span>}
              {bonus && <span className="font-normal tabular-nums"> · {formatMoney(bonus.total!, m)} bonus</span>}
              {m === 'bonus' && t.converted?.rate != null && (
                <span className="ml-2 font-normal text-zinc-400" data-testid="bonus-converted" title="Real money won from bonus / bonus spent">
                  converted {formatPercent(t.converted.rate)}
                </span>
              )}
            </h3>
            {t.books.length === 0 && t.missing.length === 0 && !bonus && <p className="text-zinc-500">No {MONEY_LABEL[m].toLowerCase()} money yet.</p>}
            <ul className="space-y-0.5">
              {t.books.map((b) => (
                <BookLine key={b.book} b={b} conv={m === 'bonus' ? bookConversion(bets, b.book).rate : null} />
              ))}
              {bonus?.books.map((b) => <BookLine key={`bonus:${b.book}`} b={b} conv={null} bonus />)}
              {t.loose > 0 && (
                <li className="flex items-baseline justify-between gap-2 text-zinc-500" data-testid="bankroll-loose">
                  <span>In ladders with no book yet</span>
                  <span className="tabular-nums">{formatMoney(-t.loose, m)}</span>
                </li>
              )}
              {t.missing.map((book) => (
                <li key={book} className="flex items-center justify-between gap-2 text-zinc-500" data-testid="missing-start">
                  <span>{book || 'no book'}: -</span>
                  <button className="text-emerald-400 hover:underline" onClick={() => openMoney({ prefill: { money: m, book } })}>
                    set starting balance
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function BookLine({ b, conv, bonus = false }: { b: BookBalance; conv: number | null; bonus?: boolean }) {
  return (
    <li className="text-zinc-300" data-testid={bonus ? 'bankroll-book-hypo-bonus' : 'bankroll-book'}>
      <div className="flex items-baseline justify-between gap-2">
        <span>{b.book || 'All books'}</span>
        <span className="tabular-nums">
          <span className={b.balance < 0 ? 'text-red-400' : 'text-zinc-100'}>{formatMoney(b.balance, b.money)}{bonus && ' bonus'}</span>
          {b.pending > 0 && <span className="ml-1.5 text-zinc-500">({formatMoney(b.pending, b.money)} pending)</span>}
        </span>
      </div>
      {(b.nextExpiry || b.expired.length > 0 || conv != null) && (
        <div className="pl-3 text-[11px] text-zinc-500">
          {b.nextExpiry && (
            <span data-testid="next-expiry">
              {formatMoney(b.nextExpiry.amount, b.money)} expires {formatDayMonth(b.nextExpiry.date)}
            </span>
          )}
          {b.expired.map((x) => (
            <span key={x.entryId} className="ml-2 text-amber-400/80" data-testid="expired-unused">
              {formatMoney(x.amount, b.money)} expired unused ({formatDate(x.expiry)})
            </span>
          ))}
          {conv != null && <span className="ml-2">converted {formatPercent(conv)}</span>}
        </div>
      )}
    </li>
  );
}

/** Under the stake: "Balance Bet365 R$ 500,00 · left after this bet R$ 450,00", a warning when the stake is more. `ladder`: its first bet, paid with the money already in it. */
export function BalanceHint({ money, hypoBonus, book, stake, ladder }: { money: Money; hypoBonus?: boolean; book: string; stake: number; ladder?: string }) {
  const { bankroll, waitingLadders } = useApp();
  const free = balanceOf(bankroll, hypoBonus ? 'hypoBonus' : money, book);
  if (free == null) return null;
  const bal = Math.round((free + heldFor(bankroll, ladder ? waitingLadders.find((s) => s.id === ladder) : undefined, money, book)) * 100) / 100;
  const left = Math.round((bal - stake) * 100) / 100;
  const over = stake > 0 && stake > bal;
  return (
    <p className={`text-xs ${over ? 'text-amber-300' : 'text-zinc-400'}`} data-testid="balance-hint">
      {over && '⚠ '}
      {hypoBonus ? HYPO_BONUS : MONEY_LABEL[money]} balance{book ? ` at ${book}` : ''}: <span className="tabular-nums">{formatMoney(bal, money)}</span>
      {stake > 0 && (
        <>
          {' · '}left after this bet: <span className="tabular-nums">{formatMoney(left, money)}</span>
        </>
      )}
      {over && ' · the stake is more than the balance'}
    </p>
  );
}

/** The insert / take out money form (one form for every type), opened from the bankroll or with M. */
export function MoneyFormModal() {
  const { moneyForm } = useApp();
  if (!moneyForm) return null;
  return <MoneyForm key={moneyForm.key} />;
}

function MoneyForm() {
  const { moneyForm, saveEntry, closeMoney, suggestFor, listFor, notify } = useApp();
  const edit = moneyForm?.edit;
  const pre = moneyForm?.prefill ?? {};
  const [money, setMoney] = useState<Money>(() => edit?.money ?? pre.money ?? (MONEY.find((m) => m === localStorage.getItem(LAST_TYPE)) || 'real'));
  const [hypo, setHypo] = useState(edit?.hypoBonus ?? pre.hypoBonus ?? false);
  const [direction, setDirection] = useState(edit?.direction ?? pre.direction ?? 'in');
  // BT-354: H$ that is hypothetical bonus
  const hypoBonus = money === 'hypothetical' && hypo;
  const canExpire = (money === 'bonus' || hypoBonus) && direction === 'in';
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [book, setBook] = useState(edit?.book ?? pre.book ?? '');
  const [date, setDate] = useState(formatDate(edit?.date ?? todayISO()));
  const [note, setNote] = useState(edit?.note ?? '');
  const [expiry, setExpiry] = useState(edit?.expiry ? formatDate(edit.expiry) : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  useEffect(() => amountRef.current?.focus(), []);

  const save = async (another: boolean) => {
    if (saving) return;
    const a = parseNumber(amount);
    if (a == null || a <= 0) return setError('Amount must be a number above 0');
    const d = parseDateInput(date);
    if (!d) return setError('Date must be dd/mm/yyyy');
    const x = expiry.trim() ? parseDateInput(expiry) : null;
    if (expiry.trim() && !x) return setError('Expiry must be dd/mm/yyyy');
    const input: EntryInput = { money, hypoBonus, direction, amount: a, book: book.trim(), date: d, note: note.trim(), expiry: canExpire ? x : null };
    setSaving(true);
    setError('');
    try {
      await saveEntry(input, edit?.id);
      localStorage.setItem(LAST_TYPE, money);
      notify(`${direction === 'in' ? 'Inserted' : 'Taken out'}: ${formatMoney(a, money)}${hypoBonus ? ' bonus' : ''}${input.book ? ` at ${input.book}` : ''}`);
      if (another && !edit) {
        setAmount('');
        setNote('');
        setExpiry('');
        amountRef.current?.focus();
      } else closeMoney();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMoney();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void save(e.shiftKey);
    }
  };
  const title = edit ? 'Edit money entry' : direction === 'in' ? 'Insert money' : 'Take out money';

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-16" onMouseDown={(e) => e.target === e.currentTarget && closeMoney()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="card w-full max-w-lg space-y-4 p-5"
        onKeyDown={onKeyDown}
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {/* taking money out was not asked for by the owner: added because a bankroll is wrong without it */}
          <label className="flex items-center gap-1.5 text-xs text-zinc-400" title="A withdrawal, or a correction">
            <input type="checkbox" checked={direction === 'out'} onChange={(e) => setDirection(e.target.checked ? 'out' : 'in')} aria-label="Take out" />
            Take out
          </label>
        </div>
        <div role="radiogroup" aria-label="Money type" className="inline-flex rounded-md border border-zinc-700 p-0.5 text-sm">
          {MONEY.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={money === m}
              className={`rounded px-3 py-1 ${money === m ? (m === 'hypothetical' ? 'bg-violet-500/25 text-violet-200' : m === 'bonus' ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-white') : 'text-zinc-400 hover:text-white'}`}
              onClick={() => setMoney(m)}
            >
              {MONEY_LABEL[m]}
            </button>
          ))}
        </div>
        {money === 'hypothetical' && (
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="Its own balance, for PPs and bets that pay without the stake">
            <input type="checkbox" checked={hypo} onChange={(e) => setHypo(e.target.checked)} />
            {HYPO_BONUS}
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <L label="Amount *">
            <input ref={amountRef} className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
          </L>
          <L label={money === 'hypothetical' && !hypo ? 'Book (optional)' : 'Book *'}>
            <Autocomplete value={book} onChange={setBook} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Book" />
          </L>
          <L label="Date">
            <DateField value={date} onChange={setDate} aria-label="Date" />
          </L>
          {canExpire && (
            <L label="Expires (optional)">
              <DateField value={expiry} onChange={setExpiry} aria-label="Expiry" />
            </L>
          )}
        </div>
        <L label="Note">
          <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="deposit, welcome bonus, correction" aria-label="Note" />
        </L>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={closeMoney}>
            Cancel
          </button>
          {!edit && (
            <button type="button" className="btn" disabled={saving} onClick={() => void save(true)}>
              Save and add another
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {edit ? 'Save changes' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

function L({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

/**
 * BT-38: the unit size per money type: a fixed amount per unit (not a share of the bankroll). Saved on Enter or when
 * the field is left; clearing it removes the unit size. The first time a type gets one, an offer (once) to give it to
 * that type's older bets too. Changing it later never rewrites any bet (a bulk rescale, 2026-11-28, was removed the
 * same day after it cut every hypothetical stake to a third).
 * Shared by the Bankroll page card and the top bar's view menu (2026-11-28).
 */
function useUnitSizes() {
  const { units, saveUnits, applyUnits, bets, notify } = useApp();
  const [draft, setDraft] = useState<Record<Money, string>>(() => Object.fromEntries(MONEY.map((m) => [m, units.unitSizes[m] == null ? '' : String(units.unitSizes[m])])) as Record<Money, string>);
  const [offer, setOffer] = useState<Money | null>(null);
  const older = (m: Money) => bets.filter((b) => b.money === m && b.unitSize == null).length;

  const commit = async (m: Money) => {
    const text = draft[m].trim();
    const value = text ? parseNumber(text) : null;
    if (text && !(value != null && value > 0)) return notify('A unit size is an amount above 0, e.g. 100', 'error');
    if (value === units.unitSizes[m]) return;
    const first = units.unitSizes[m] == null && value != null && !units.offered.includes(m);
    const wantsOffer = first && older(m) > 0;
    // the offer is made once: a type with no older bets is marked as offered at once
    const offered = first && !wantsOffer ? [...units.offered, m] : units.offered;
    await saveUnits({ unitSizes: { ...units.unitSizes, [m]: value }, offered }).catch(() => undefined);
    notify(value == null ? `${MONEY_LABEL[m]}: no unit size` : `${MONEY_LABEL[m]}: 1u = ${formatMoney(value, m)}`);
    if (wantsOffer) setOffer(m);
  };
  const answer = async (m: Money, apply: boolean) => {
    setOffer(null);
    await saveUnits({ unitSizes: units.unitSizes, offered: [...new Set([...units.offered, m])] }).catch(() => undefined);
    if (!apply) return;
    const n = await applyUnits(m).catch((e: Error) => {
      notify(e.message, 'error');
      return null;
    });
    if (n != null) notify(`${n} older ${MONEY_LABEL[m]} ${n === 1 ? 'bet' : 'bets'} now count 1u = ${formatMoney(units.unitSizes[m] ?? 0, m)}`);
  };

  /** The "1u =" box of one money type; `inline`: label and box on one line (the Bets page headline). */
  const field = (m: Money, label: string, inputLabel: string, inline = false) => (
    <label key={m} className={inline ? 'flex items-center gap-1.5' : 'flex flex-col gap-0.5'}>
      <span className={`text-[11px] ${MONEY_TEXT[m] || 'text-zinc-500'}`}>{label}</span>
      <input
        className={inline ? 'field w-20 px-1.5 py-0.5 text-xs tabular-nums' : 'field w-28 tabular-nums'}
        inputMode="decimal"
        placeholder="not set"
        value={draft[m]}
        aria-label={inputLabel}
        onChange={(e) => setDraft((d) => ({ ...d, [m]: e.target.value }))}
        onBlur={() => void commit(m)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
    </label>
  );

  const panels = (
    <>
      {offer && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-sky-800 bg-sky-950/40 px-3 py-2 text-xs text-sky-100" role="alertdialog" aria-label="Apply unit size to older bets" data-testid="unit-offer">
          <span>
            Give the {older(offer)} older {MONEY_LABEL[offer]} {older(offer) === 1 ? 'bet' : 'bets'} (placed before any unit size) this unit size too, 1u = {formatMoney(units.unitSizes[offer] ?? 0, offer)}? Asked once.
          </span>
          <button className="btn btn-primary text-xs" onClick={() => void answer(offer, true)}>
            Apply to older bets
          </button>
          <button className="btn text-xs" onClick={() => void answer(offer, false)}>
            No, keep them in money
          </button>
        </div>
      )}
    </>
  );
  return { field, panels, older };
}

export function UnitSizesCard() {
  const { field, panels } = useUnitSizes();
  return (
    <section className="card p-4" data-testid="unit-sizes">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-2">
          <h2 className="text-sm font-semibold">Unit size</h2>
          <p className="text-xs text-zinc-500">Money per unit, per type. Type a stake as &quot;1u&quot;; U shows amounts in units.</p>
        </div>
        {MONEY.map((m) => field(m, `${MONEY_LABEL[m]}: 1u =`, `Unit size ${MONEY_LABEL[m]}`))}
      </div>
      {panels}
    </section>
  );
}

/**
 * 2026-11-28: the unit size of the money shown, in the top bar's view menu, so units can be set up from any page;
 * with every type shown ("both"), one box per type. Bets with no unit size still show in money: said under the boxes.
 */
export function MenuUnitSizes({ scope }: { scope: Money | 'both' }) {
  const { field, panels, older } = useUnitSizes();
  const types: Money[] = scope === 'both' ? [...MONEY] : [scope];
  const bare = types.reduce<number>((n, m) => n + older(m), 0);
  return (
    <div className="w-80 whitespace-normal" data-testid="menu-unit-sizes">
      <div className="flex flex-wrap gap-3">{types.map((m) => field(m, `${MONEY_LABEL[m]}: 1u =`, `One unit ${MONEY_LABEL[m]}`))}</div>
      {bare > 0 && (
        <p className="mt-1 text-[11px] text-zinc-500" data-testid="menu-units-bare">
          {bare} {bare === 1 ? 'bet has' : 'bets have'} no unit size, so {bare === 1 ? 'it shows' : 'they show'} in money.
        </p>
      )}
      {panels}
    </div>
  );
}

/**
 * 2026-11-28: the H$ unit size always at hand in the Bets page headline (Open tile): every H$ bet's money is its
 * units times this. Remounted (keyed) when the saved size changes, so the box shows it once loaded.
 */
export function HeadlineUnitSize() {
  const { units } = useApp();
  return <HeadlineUnitSizeBox key={String(units.unitSizes.hypothetical)} />;
}
function HeadlineUnitSizeBox() {
  const { field, panels } = useUnitSizes();
  return (
    <div className="flex flex-col items-end" data-testid="headline-unit-size" title="Hypothetical: money per unit. Every H$ bet shows its units times this.">
      {field('hypothetical', '1u = H$', 'Hypothetical unit size', true)}
      {panels}
    </div>
  );
}
