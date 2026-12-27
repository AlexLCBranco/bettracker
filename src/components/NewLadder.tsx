'use client';

// "New ladder" on the Ladders page: pick a win, pick pending bets (their picks are copied as its legs, or the bets themselves become it), or type any amount in R$, B$ or H$; "Start ladder" puts the money in it and
// its first bet comes later (src/lib/ladderSeed.ts), or now with "Add first bet". And the lines of the ladders waiting.

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { joinSeeds, seedParts, seedWins, startingSeeds, takesMoney, type LadderSeed } from '@/lib/ladderSeed';
import { isPlaying, ladderItems } from '@/lib/ladderLog';
import { formatDate } from '@/lib/dates';
import { pickWins, readyWins, type PickWin } from '@/lib/ladderReady';
import { formatMoney, formatOdds, MONEY_SYMBOL, profitMoney } from '@/lib/money';
import { ladderNext, newRolloverId } from '@/lib/rollover';
import { betLabel } from '@/lib/dutch';
import { goalStart, readGoal } from '@/lib/ladderGoal';
import { joinPlan, pendingStarts } from '@/lib/ladderLegs';
import { tidyText } from '@/lib/tidy';
import type { Bet, Money } from '@/lib/types';
import { betWinnings } from '@/lib/ladderMoney';
import { readStake } from '@/lib/units';
import type { BetForm } from '@/lib/form';
import { useApp, type BetFrom, type LadderStart } from './AppProvider';
import { GoalBox } from './GoalBox';
import { useNamesApart } from './LadderMoney';
import { MoneySelect } from './Money';
import { MONEY_TEXT } from './moneyStyle';
import { CANCEL_TITLE } from './CancelledLadders';
import { dutchLadderPath } from './useOpenLadder';
import type { Rollover } from './useRollover';
import { useTwice } from './useTwice';

/** Wins listed before typing in the search box narrows them. */
const SHOWN = 50;

/** What the bet form needs for a ladder's first bet: its amount, money, goal and where it came from filled in. */
export const firstBetOf = (s: LadderSeed): [Partial<BetForm>, undefined, LadderStart, BetFrom | undefined] => [
  { stake: String(s.amount), money: s.money, ...(s.book ? { book: s.book } : {}) },
  undefined,
  { goalRungs: s.goalRungs, goalAmount: s.goalAmount, id: s.id, added: s.added },
  s.source ? { source: s.source } : undefined,
];

function useFirstBet() {
  const { openNew } = useApp();
  return (s: LadderSeed) => openNew(...firstBetOf(s));
}

export function NewLadder({ rollover, onClose }: { rollover: Rollover; onClose(): void }) {
  const { bets, ladderWins, waitingLadders, names, units, appSettings, saveLadderSeed } = useApp();
  const firstBet = useFirstBet();
  const twice = useTwice();
  const wins = useMemo(
    () => pickWins(readyWins([...ladderWins.values()], bets, waitingLadders.flatMap(seedWins)), bets, names),
    [ladderWins, bets, waitingLadders, names],
  );
  const pendings = useMemo(() => pendingStarts(bets), [bets]);
  const [how, setHow] = useState<'win' | 'pending' | 'amount'>(wins.length ? 'win' : pendings.length ? 'pending' : 'amount');
  // only the picks are copied: the bets stay, and the ladder has a stake of its own
  const [keep, setKeep] = useState(true);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [search, setSearch] = useState('');
  const [key, setKey] = useState<string | null>(null);
  // BT-250: only what the won bet won goes in: the bet stays a plain one
  const [onlyWon, setOnlyWon] = useState(false);
  const [amount, setAmount] = useState('');
  const [money, setMoney] = useState<Money>('real');
  // null until typed: the default goal, in units of the ladder's money (BT-188)
  const [goalPick, setGoal] = useState<string | null>(null);
  const [error, setError] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (how === 'amount') amountRef.current?.focus();
    else box.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus();
  }, [how]);

  const words = search.trim().toLowerCase();
  const found = words ? wins.filter((w) => `${w.name} ${w.what} ${formatDate(w.date)}`.toLowerCase().includes(words)) : wins;
  const picked = how === 'win' ? found.find((w) => w.key === key) : undefined;
  const nameOf = (b: Bet) => tidyText(b.betText || betLabel(b), names) || '(no text)';
  const open = words ? pendings.filter((b) => `${nameOf(b)} ${b.book} ${formatDate(b.gameDate)}`.toLowerCase().includes(words)) : pendings;
  const chosen = how === 'pending' ? pendings.filter((b) => ticked.has(b.id)) : [];
  const plan = chosen.length ? joinPlan(chosen.map((b) => ({ kind: 'bet', bet: b })), keep) : null;
  const tick = (b: Bet) => {
    const next = new Set(ticked);
    if (!next.delete(b.id)) next.add(b.id);
    setTicked(next);
    setError('');
  };
  const winnings = betWinnings(picked?.bet);
  const apart = onlyWon ? winnings : null;
  // a won bet is rung 1 itself: all it paid rides
  const bet = apart ? undefined : picked?.bet;
  const moneyNow = picked ? picked.money : (chosen[0]?.money ?? (how === 'pending' ? 'real' : money));
  const goal = goalPick ?? goalStart(appSettings.goalUnits, moneyNow, units.unitSizes);
  const read = plan?.ok ? readStake(amount, plan.money, units.unitSizes) : null;
  const pick = (w: PickWin) => {
    setKey(w.key);
    setAmount(String((onlyWon && betWinnings(w.bet)?.amount) || w.amount));
    setError('');
  };
  const go = (now: boolean) => {
    if (how === 'pending' && !chosen.length) return setError('Pick the pending bet it starts from');
    if (how === 'win' && !picked) return setError('Pick the win it starts from');
    // an amount typed as "H$2u" picks the money: the goal is in units of that one
    const typedMoney = how === 'amount' ? (readStake(amount, moneyNow, units.unitSizes)?.money ?? moneyNow) : moneyNow;
    const g = readGoal(goalPick ?? goalStart(appSettings.goalUnits, typedMoney, units.unitSizes), typedMoney, units.unitSizes);
    if (!g.ok) return setError(g.error);
    const goals = { goalRungs: null, goalAmount: g.amount };
    if (how === 'pending') {
      if (!plan?.ok) return setError(plan?.error ?? '');
      if (!read?.ok || !(read.amount > 0) || read.money !== plan.money) return setError('Type what the ladder starts with');
      void rollover.join(plan, read.amount, goals);
      return onClose();
    }
    if (bet) {
      rollover.startLadder(bet, goals, now);
      return onClose();
    }
    const typed = readStake(amount, moneyNow, units.unitSizes);
    if (!typed) return setError('Type the amount it starts with');
    if (!typed.ok) return setError(typed.error);
    if (!(typed.amount > 0)) return setError('The amount must be above 0');
    if (picked && typed.money !== picked.money) return setError(`That win paid in ${MONEY_SYMBOL[picked.money]}`);
    const from = picked?.win?.from;
    const seed: LadderSeed = { id: newRolloverId(), amount: typed.amount, money: typed.money, book: from?.prefill.book ?? '', source: from?.source ?? null, ...goals, createdAt: new Date().toISOString() };
    if (apart) {
      // BT-212: won twice: each one's winnings are a ladder of its own; the form is for the first
      let first = true;
      void twice.each('Start a ladder', [picked!.bet!], ([x]) => {
        const own: LadderSeed = { ...seed, id: newRolloverId(), book: x!.book, source: { kind: 'bet-win', of: 'bet', id: x!.id } };
        if (now && first) firstBet(own);
        else saveLadderSeed(own);
        first = false;
      });
    } else if (now) firstBet(seed);
    else saveLadderSeed(seed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-10" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label="New ladder"
        className="card w-full max-w-xl space-y-4 p-5"
        onKeyDown={(e) => {
          // the page's own keys (N, A, Z…) stay out of it
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          go(false);
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">New ladder</h2>
          <span className="text-xs text-zinc-500">Enter starts it · Esc closes</span>
        </div>
        <div role="radiogroup" aria-label="Starts from" className="inline-flex rounded-md border border-zinc-700 p-0.5 text-sm">
          {(['win', 'pending', 'amount'] as const).map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={how === h}
              className={`rounded px-3 py-1 ${how === h ? 'bg-indigo-500/25 text-indigo-100' : 'text-zinc-400 hover:text-white'}`}
              onClick={() => {
                setHow(h);
                setKey(null);
                setTicked(new Set());
                setSearch('');
                setAmount('');
                setError('');
              }}
            >
              {{ win: 'From a win', pending: 'From pending bets', amount: 'Any amount' }[h]}
            </button>
          ))}
        </div>

        {how === 'win' && (
          <div className="space-y-2">
            <input type="search" className="field" placeholder="Search your wins" aria-label="Search your wins" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div role="listbox" aria-label="Wins" className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
              {found.slice(0, SHOWN).map((w) => (
                <button
                  key={w.key}
                  type="button"
                  role="option"
                  aria-selected={key === w.key}
                  className={`flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-sm ${key === w.key ? 'bg-indigo-500/20' : 'hover:bg-zinc-900'}`}
                  onClick={() => pick(w)}
                  data-win={w.key}
                >
                  <b className={`shrink-0 tabular-nums ${MONEY_TEXT[w.money] || 'text-white'}`}>{formatMoney(w.amount, w.money)}</b>
                  <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">{w.name}</span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {w.what} · {formatDate(w.date)}
                  </span>
                </button>
              ))}
              {!found.length && <p className="px-3 py-4 text-center text-sm text-zinc-500">{wins.length ? 'No win matches.' : 'No win is free to start a ladder. Use any amount instead.'}</p>}
            </div>
            {found.length > SHOWN && <p className="text-xs text-zinc-500">The newest {SHOWN} of {found.length}. Search to find an older one.</p>}
          </div>
        )}

        {how === 'pending' && (
          <div className="space-y-2">
            <input type="search" className="field" placeholder="Search your pending bets" aria-label="Search your pending bets" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div role="listbox" aria-multiselectable="true" aria-label="Pending bets" className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
              {open.slice(0, SHOWN).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="option"
                  aria-selected={ticked.has(b.id)}
                  className={`flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-sm ${ticked.has(b.id) ? 'bg-indigo-500/20' : 'hover:bg-zinc-900'}`}
                  onClick={() => tick(b)}
                >
                  <span aria-hidden className={`w-3 shrink-0 ${ticked.has(b.id) ? 'text-indigo-200' : 'text-zinc-600'}`}>
                    {ticked.has(b.id) ? '✓' : '+'}
                  </span>
                  <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">
                    {nameOf(b)} <span className="text-zinc-400">@ {formatOdds(b.odds, 2)}</span>
                  </span>
                  <b className={`shrink-0 tabular-nums ${MONEY_TEXT[b.money] || 'text-white'}`}>{formatMoney(b.stake, b.money)}</b>
                  <span className="shrink-0 text-xs text-zinc-500">{formatDate(b.gameDate)}</span>
                </button>
              ))}
              {!open.length && <p className="px-3 py-4 text-center text-sm text-zinc-500">{pendings.length ? 'No pending bet matches.' : 'No pending bet can start a ladder: log one first, or use any amount.'}</p>}
            </div>
            {open.length > SHOWN && <p className="text-xs text-zinc-500">The newest {SHOWN} of {open.length}. Search to find an older one.</p>}
          </div>
        )}

        {(how === 'amount' || picked || chosen.length > 0) && (
          <div className="flex flex-wrap items-end gap-3">
            <Label text={`Starts with (${MONEY_SYMBOL[moneyNow]})`}>
              <input ref={amountRef} className="field w-36" inputMode="decimal" value={amount} readOnly={!!bet} placeholder='150 or "1u"' title={bet ? 'All it paid rides on the next rung' : 'An amount, or units: "1u"'} onChange={(e) => setAmount(e.target.value)} aria-label="Starts with" />
            </Label>
            {how === 'amount' && (
              <Label text="Money">
                <MoneySelect value={money} onChange={setMoney} className="field w-44" />
              </Label>
            )}
            <Label text="Goal (optional)">
              <GoalBox money={moneyNow} value={goal} onChange={setGoal} />
            </Label>
          </div>
        )}
        {winnings && (
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="On: the bet stays a plain won bet, and the ladder starts with what it won. Off: the bet becomes rung 1.">
            <input
              type="checkbox"
              checked={onlyWon}
              onChange={(e) => {
                setOnlyWon(e.target.checked);
                setAmount(String(e.target.checked ? winnings.amount : picked!.amount));
                setError('');
              }}
            />
            Only the winnings ({formatMoney(winnings.amount, winnings.money)})
          </label>
        )}
        {chosen.length > 0 && (
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="On: the ladder is a copy of the picks, with its own stake. Off: the bets become the ladder and leave the log.">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            Keep the original {chosen.length === 1 ? 'bet' : 'bets'} too
          </label>
        )}
        {plan && (
          <p className={`text-sm ${plan.ok ? 'text-zinc-400' : 'text-amber-300'}`} data-testid="pending-plan">
            {!plan.ok ? plan.error : `${plan.legs} ${plan.legs === 1 ? 'leg' : 'legs'} @ ${formatOdds(plan.odds, 2)}${read?.ok && read.amount > 0 ? `: ${formatMoney(read.amount, plan.money)} pays ${formatMoney(Math.round(read.amount * (plan.odds - (plan.money === 'bonus' ? 1 : 0)) * 100) / 100, profitMoney(plan.money))}` : ''}. One miss ends it.`}
          </p>
        )}
        {apart && <p className="text-sm text-zinc-400">Only what this bet won goes on rung 1. Its {formatMoney(apart.kept, apart.money)} stake stays yours.</p>}
        {bet && <p className="text-sm text-zinc-400">This bet becomes rung 1. All it paid goes on rung 2.</p>}
        {moneyNow === 'bonus' && <p className="text-sm text-amber-300">Bonus money: when rung 1 wins, only its winnings go on, as R$.</p>}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          {how !== 'pending' && (
            <button type="button" className="btn" onClick={() => go(true)} title={bet ? 'Start it and open the form for rung 2' : 'Open the form for its first bet: the ladder starts when you save it'}>
              {bet ? 'Add rung 2' : 'Add first bet'}
            </button>
          )}
          <button type="submit" className="btn btn-primary" title={how === 'pending' || bet ? undefined : 'The money goes into the ladder now; its first bet comes when you want'}>
            Start ladder
          </button>
        </div>
      </form>
    </div>
  );
}

const Label = ({ text, children }: { text: string; children: ReactNode }) => (
  <label className="block space-y-1 text-xs text-zinc-400">
    <span className="block">{text}</span>
    {children}
  </label>
);

/** The ladders waiting for their first bet, in any money: the money filter never hides them. `sel`: the row "View ladder" asked for. */
export function WaitingLadders({ sel }: { sel: string | null }) {
  const { waitingLadders, cancelLadderSeed, changeLadderSeeds, loaded, bets, names } = useApp();
  const firstBet = useFirstBet();
  const router = useRouter();
  const namesOf = useNamesApart();
  // BT-180: money put into a running ladder is a line of that ladder
  const seeds = useMemo(() => startingSeeds(waitingLadders, bets), [waitingLadders, bets]);
  const running = useMemo(() => ladderItems(bets).filter(isPlaying), [bets]);
  // the line whose list is open: another amount to join, or a ladder to put it into
  const [picking, setPicking] = useState<{ id: string; what: 'join' | 'ladder' } | null>(null);
  const picked = loaded && seeds.some((s) => `rollover:${s.id}` === sel) ? sel : null;
  useEffect(() => {
    if (picked) document.querySelector(`[data-key="${picked}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  if (!loaded || !seeds.length) return null;
  const nameOf = new Map(namesOf(seeds.map(seedParts)).map((name, i) => [seeds[i]!.id, name]));
  const from = (s: LadderSeed) => nameOf.get(s.id);
  const amountOf = (s: LadderSeed) => <b className={MONEY_TEXT[s.money] || 'text-white'}>{formatMoney(s.amount, s.money)}</b>;
  const join = (s: LadderSeed, other: LadderSeed) => {
    const one = joinSeeds(s, other, newRolloverId());
    if (one) changeLadderSeeds(`Joined: ${formatMoney(s.amount, s.money)} + ${formatMoney(other.amount, other.money)} = ${formatMoney(one.amount, one.money)}`, [one], [s, other]);
    setPicking(null);
  };
  const put = (s: LadderSeed, ladder: string) => {
    changeLadderSeeds(`Added to the ladder: ${formatMoney(s.amount, s.money)}`, [{ ...s, into: ladder }], []);
    setPicking(null);
  };
  const more = 'rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white';
  // the button whose list is open looks pressed
  const pressed = 'rounded border border-indigo-400 bg-indigo-600/40 px-2 py-0.5 text-xs text-white';
  const choice = 'flex w-full flex-wrap items-baseline gap-x-3 px-3 py-1.5 text-left text-sm hover:bg-zinc-900';
  const line = (s: LadderSeed) => {
    const others = seeds.filter((x) => x.id !== s.id && x.money === s.money);
    const ladders = running.filter((x) => takesMoney(x.bets) === s.money);
    const open = picking?.id === s.id ? picking.what : null;
    const toggle = (what: 'join' | 'ladder') => setPicking(open === what ? null : { id: s.id, what });
    return {
      buttons: (
        <>
          {others.length > 0 && (
            <button type="button" className={open === 'join' ? pressed : more} aria-expanded={open === 'join'} title="Make this and another waiting amount one" onClick={() => toggle('join')}>
              Join…
            </button>
          )}
          {ladders.length > 0 && (
            <button type="button" className={open === 'ladder' ? pressed : more} aria-expanded={open === 'ladder'} title="Put it into a ladder that is running: it goes on that ladder's next rung" onClick={() => toggle('ladder')}>
              Add to a ladder…
            </button>
          )}
        </>
      ),
      list: open && (open === 'join' ? others : ladders).length > 0 && (
        <div role="group" aria-label={open === 'join' ? 'Join with:' : 'Add to:'} className="w-full space-y-1 pb-1" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setPicking(null))}>
          <p className="px-3 text-xs font-semibold text-zinc-400">{open === 'join' ? 'Join with:' : 'Add to:'}</p>
          <div className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
          {open === 'join'
            ? others.map((x) => (
                <button key={x.id} type="button" className={choice} onClick={() => join(s, x)}>
                  {amountOf(x)}
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">from {from(x)}</span>
                  <span className="shrink-0 text-xs text-zinc-400">→ makes {formatMoney(joinSeeds(s, x, s.id)!.amount, s.money)}</span>
                </button>
              ))
            : ladders.map((x) => (
                <button key={x.id} type="button" className={choice} onClick={() => put(s, x.id)}>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.bets.map((b) => tidyText(b.betText || betLabel(b), names)).join(' → ')}</span>
                  <span className="shrink-0 text-xs text-zinc-400">{ladderNext(x.bets, formatMoney)}</span>
                </button>
              ))}
          </div>
        </div>
      ),
    };
  };
  return (
    <section aria-label="Ladders waiting for their first bet" className="card divide-y divide-zinc-800 border-indigo-500/40" data-testid="ladders-waiting">
      {seeds.map((s) => {
        const { buttons, list } = line(s);
        return (
        <div key={s.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-sm text-zinc-200 ${picked === `rollover:${s.id}` ? 'bg-indigo-500/20' : ''}`} data-testid="ladder-waiting" data-seed={s.id} data-key={`rollover:${s.id}`} data-selected={picked === `rollover:${s.id}` || undefined}>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="font-semibold text-indigo-200">Waiting for its first bet:</span> {amountOf(s)} from {from(s)}
            {s.goalRungs != null && <span className="text-zinc-400"> · goal {s.goalRungs} rungs</span>}
            {s.goalRungs == null && s.goalAmount != null && <span className="text-zinc-400"> · goal {formatMoney(s.goalAmount, profitMoney(s.money))}</span>}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <button type="button" className="rounded border border-indigo-700 px-2 py-0.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30" onClick={() => firstBet(s)}>
              Add first bet
            </button>
            <button type="button" className={more} title="Make its first bet a dutch: the whole amount is split across several selections" onClick={() => router.push(dutchLadderPath(s.id))} data-testid="first-dutch">
              Add dutch
            </button>
            {buttons}
            <button type="button" className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" title={CANCEL_TITLE} onClick={() => cancelLadderSeed(s)}>
              Cancel ladder
            </button>
          </span>
          {list}
        </div>
        );
      })}
    </section>
  );
}
