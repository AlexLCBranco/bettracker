'use client';

// BT-30: the PP page. Batches newest first, one row each; "New batch" starts one. Click a row to open it.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { Autocomplete } from '@/components/Autocomplete';
import { DateField } from '@/components/DateField';
import { MoneySelect } from '@/components/Money';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { BonusFromField } from '@/components/MissionBonus';
import { BonusField, BonusNoteField, parseOwn, useBonusAt } from '@/components/pp/Bonus';
import { CeilingField, ceilingText, parseCeiling } from '@/components/pp/Ceiling';
import { SizeSelect, SizeTag, sizeTitle, StakePer } from '@/components/pp/Size';
import { AcrossBatches } from '@/components/pp/PPStats';
import { formatDate, parseDateInput, todayISO } from '@/lib/dates';
import { missionsToTie, usesBonus } from '@/lib/missionBonus';
import { formatMoney, formatOdds, parseNumber, profitMoney } from '@/lib/money';
import { batchSummary, DEFAULT_TARGET, DEFAULT_TIERS, defaultBatchName, isMixed, startingCeiling, startingSize } from '@/lib/pp';
import { bookKey, DEFAULT_LOWEST, lowestAt, sizeAmount, stakeLabel, type PPSize } from '@/lib/ppSize';
import type { Money } from '@/lib/types';

const LAST_MONEY = 'bettracker:pp-money';

export default function PPPage() {
  const { batches, loaded } = useApp();
  const [creating, setCreating] = useState(false);
  const rows = useMemo(() => batches.map((b) => ({ b, s: batchSummary(b) })), [batches]);
  if (!loaded) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">PP</h1>
          <p className="text-sm text-zinc-400">Batches of PPs built from one pool of legs. Settle each leg once; every PP follows. PPs never count in the Bets or Analytics totals.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          New batch
        </button>
      </div>
      {creating && <NewBatch onClose={() => setCreating(false)} />}
      {/* BT-32: what the research says, over all batches */}
      <AcrossBatches batches={batches} />
      <section className="card overflow-x-auto">
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">No batches yet. Start one with “New batch”.</p>
        ) : (
          <table className="w-full text-sm" data-testid="batches">
            <thead>
              <tr className="text-left text-[11px] text-zinc-500">
                <th className="px-3 py-2 font-medium">Batch</th>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 text-right font-medium" title="Tickets won / alive / dead">Won / alive / dead</th>
                <th className="px-3 py-2 text-right font-medium">One leg away</th>
                <th className="px-3 py-2 text-right font-medium">Staked</th>
                <th className="px-3 py-2 text-right font-medium">Returned</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ b, s }) => (
                <tr key={b.id} className="border-t border-zinc-900 hover:bg-zinc-900/50" data-testid="batch-row" data-batch-id={b.id}>
                  <td className="px-3 py-1.5">
                    <Link href={`/pp/${b.id}`} className="font-semibold text-zinc-100 hover:underline [overflow-wrap:anywhere]">
                      {b.name}
                    </Link>{' '}
                    <SizeTag batch={b} />
                    <div className="text-[11px] text-zinc-500">
                      {s.tickets} PPs · {b.legs.length} legs · {b.book || 'no book'} · <StakePer batch={b} /> · target {formatOdds(b.targetOdds, 2)}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">{formatDate(b.placedDate)}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums" data-testid="batch-counts">
                    <span className="text-emerald-400">{s.won}</span> / <span className="text-zinc-200">{s.alive}</span> / <span className="text-red-400">{s.dead}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-amber-300">{s.oneAway || ''}</td>
                  <td className={`whitespace-nowrap px-3 py-1.5 text-right tabular-nums ${MONEY_TEXT[b.money]}`}>
                    {formatMoney(s.staked, b.money)}
                    {isMixed(b) && <div className="text-[11px] text-zinc-500">{formatMoney(s.stakedOwn, b.money)} yours</div>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums" data-testid="batch-returned">
                    {formatMoney(s.returned, profitMoney(b.money))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/** A new batch: name, date, book, size (BT-133) with its stake per PP, target odds, money, a cost ceiling if wanted (BT-132). It opens in edit mode to add legs. */
function NewBatch({ onClose }: { onClose(): void }) {
  const { batches, bets, missions, saveBatch, suggestFor, listFor, defaults, lowestBets, setLowestBet } = useApp();
  const router = useRouter();
  const today = todayISO();
  const [name, setName] = useState('');
  const [date, setDate] = useState(formatDate(today));
  const [book, setBook] = useState(defaults.book ?? '');
  // BT-133: the last batch's size; a Custom one's amount too
  const [size, setSize] = useState<PPSize>(() => startingSize(batches).size);
  const [typed, setTyped] = useState(() => ceilingText(startingSize(batches).typed ?? 0));
  // the book's lowest bet while it is being changed; saved on leaving the box
  const [lowDraft, setLowDraft] = useState<string | null>(null);
  const newLowest = lowDraft == null ? null : parseCeiling(lowDraft);
  const lowest = newLowest ?? lowestAt(lowestBets, book);
  const amount = sizeAmount(size, lowest);
  const stake = amount == null ? typed : ceilingText(amount);
  const saveLowest = async () => {
    setLowDraft(null);
    if (newLowest != null && newLowest !== lowestAt(lowestBets, book)) await setLowestBet(book, newLowest);
  };
  const [target, setTarget] = useState(String(DEFAULT_TARGET));
  // PPs are mainly placed with bonus money
  const [money, setMoney] = useState<Money>(() => {
    const m = typeof window === 'undefined' ? null : localStorage.getItem(LAST_MONEY);
    return m === 'real' || m === 'hypothetical' || m === 'bonus' ? m : 'bonus';
  });
  // the last choice with this size, on or off, until changed here
  const [ceilings, setCeilings] = useState<Partial<Record<PPSize, { on: boolean; text: string }>>>({});
  const lastCeiling = startingCeiling(batches, size);
  const ceiling = ceilings[size] ?? { on: lastCeiling != null, text: lastCeiling != null ? ceilingText(lastCeiling) : '' };
  const setCeiling = (x: Partial<typeof ceiling>) => setCeilings((all) => ({ ...all, [size]: { ...ceiling, ...x } }));
  // BT-134: the bonus, and what he'd add of his own: with one, that is the ceiling
  const [bonus, setBonus] = useState('');
  const [own, setOwn] = useState('0,00');
  const [note, setNote] = useState('');
  const [bonusFrom, setBonusFrom] = useState('');
  const withBonus = money !== 'bonus' && bonus.trim() !== '';
  const have = withBonus ? parseCeiling(bonus) : null;
  // BT-309: whose bonus it is; one picked before the book or the money was changed does not stay
  // BT-354: an H$ batch takes a hypothetical one, and its amount when none is typed
  const hypo = money === 'hypothetical';
  const fromMission = hypo || usesBonus({ money, bonus: have, tickets: [] });
  const from = fromMission && (!hypo || have != null) && missionsToTie(book, null, missions, batches, bets, money).some((m) => m.id === bonusFrom) ? bonusFrom : '';
  // BT-360: the name it gets when none is typed
  const autoName = (iso: string) => defaultBatchName(iso, missions.find((m) => m.id === from)?.book);
  const bonusAt = useBonusAt(book, money, !!from);
  const pickFrom = (id: string, amount: number) => {
    setBonusFrom(id);
    if (id && hypo && !withBonus) setBonus(ceilingText(amount));
  };
  const pickSize = (next: PPSize) => {
    if (next === 'custom') setTyped(stake);
    setSize(next);
  };
  // an amount typed over the size's makes it Custom; a ceiling already set in this form stays with it
  const typeStake = (text: string) => {
    setTyped(text);
    if (size === 'custom') return;
    const mine = ceilings[size];
    if (mine) setCeilings((all) => ({ ...all, custom: mine }));
    setSize('custom');
  };
  const [error, setError] = useState('');
  const create = async () => {
    const d = parseDateInput(date);
    const s = parseNumber(stake);
    const t = parseNumber(target);
    if (!d) return setError('Date must be dd/mm/yyyy');
    if (s == null || s <= 0) return setError(`${stakeLabel(size)} must be above 0`);
    if (t == null || t <= 1) return setError('Target odds must be above 1');
    const c = withBonus ? parseOwn(own) : ceiling.on ? parseCeiling(ceiling.text) : null;
    if (withBonus && have == null) return setError('Type the bonus as an amount, or leave it empty');
    if (withBonus && c == null) return setError("Type how much of your own you'd add, or 0");
    if (!withBonus && ceiling.on && c == null) return setError('Type the cost ceiling, or turn it off');
    try {
      localStorage.setItem(LAST_MONEY, money);
      await saveLowest();
      const b = await saveBatch({ name: name.trim() || autoName(d), placedDate: d, book: book.trim(), stake: s, size, lowest, targetOdds: t, money, scheme: null, ceiling: c, ...(have != null ? { bonus: have } : {}), ...(note.trim() && (withBonus || money === 'bonus') ? { bonusNote: note.trim() } : {}), ...(from ? { bonusFrom: from } : {}), notes: '', tiers: DEFAULT_TIERS, legs: [], tickets: [] });
      router.push(`/pp/${b.id}?tab=board`);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <form
      className="card grid grid-cols-2 items-end gap-3 p-4 md:grid-cols-4 xl:grid-cols-8"
      aria-label="New batch"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <F label="Name">
        <input className="field" value={name} placeholder={autoName(parseDateInput(date) ?? today)} onChange={(e) => setName(e.target.value)} aria-label="Batch name" />
      </F>
      <F label="Placed date">
        <DateField value={date} onChange={setDate} aria-label="Placed date" />
      </F>
      <F label="Book">
        <Autocomplete
          value={book}
          onChange={(v) => {
            setBook(v);
            setLowDraft(null);
          }}
          openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)}
          aria-label="Book"
        />
      </F>
      <F label="Size">
        <SizeSelect value={size} onChange={pickSize} />
      </F>
      <F label={stakeLabel(size)}>
        <input className="field" inputMode="decimal" value={stake} onChange={(e) => typeStake(e.target.value)} aria-label={stakeLabel(size)} title={sizeTitle(size)} />
      </F>
      <F label="Target odds">
        <input className="field" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target odds" />
      </F>
      <F label="Money">
        <MoneySelect value={money} onChange={setMoney} />
      </F>
      <div className="col-span-full -mt-1 flex flex-wrap items-center gap-x-8 gap-y-1 md:order-last">
        <BonusField money={money} bonus={bonus} own={own} onBonus={setBonus} onOwn={setOwn} onUse={(n) => setBonus(ceilingText(n))} at={bonusAt} />
        {!withBonus && <CeilingField on={ceiling.on} text={ceiling.text} money={money} onToggle={(on) => setCeiling({ on })} onText={(text) => setCeiling({ text })} />}
        {(withBonus || money === 'bonus') && <BonusNoteField value={note} onChange={setNote} />}
        {fromMission && <BonusFromField book={book} money={money} value={from} onChange={pickFrom} />}
        {have != null && bonusAt && have > bonusAt.balance && (
          <p className="text-xs text-amber-300" data-testid="bonus-warning">
            ⚠ More than the bonus balance at {bonusAt.book}: {formatMoney(bonusAt.balance, bonusAt.money)}
          </p>
        )}
        {size === 'micro' && (
          <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-300" data-testid="lowest-bet">
            {bookKey(book) && (
              <label className="flex items-center gap-1.5">
                Lowest bet at {book.trim()}
                <input className="field w-20 tabular-nums" inputMode="decimal" value={lowDraft ?? ceilingText(lowest)} onChange={(e) => setLowDraft(e.target.value)} onBlur={() => void saveLowest()} title="Remembered for this book; batches already made keep their stake" />
              </label>
            )}
            <span className="text-xs text-zinc-500">
              Micro: {ceilingText(lowest)}, the lowest {lowest !== DEFAULT_LOWEST ? `${book.trim()} takes` : 'most books take'}
            </span>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          Create
        </button>
      </div>
      {error && (
        <p role="alert" className="col-span-full text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

function F({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
