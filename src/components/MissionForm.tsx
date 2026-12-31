'use client';

// BT-76: the window a mission is made and edited in.

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { openAll } from '@/lib/autocomplete';
import { parseDateInput, parseTimeInput, todayISO } from '@/lib/dates';
import { HYPO_BONUS } from '@/lib/bankroll';
import { amountMoney, COUNTS_LABEL, MISSION_COUNTS, type Mission, type MissionCounts } from '@/lib/missions';
import { addOns, draftBoxes, draftTask, filledIn, keptByHand, leftText, nameIndex, newDraft, notRead, paidWith, paysHypo, phrasings, readTask, withAddOn, withBox, withPhrase, withText, type Boxes, type Draft, type EarnKind, type Read } from '@/lib/missionText';
import { MONEY_SYMBOL, parseNumber } from '@/lib/money';
import { SITUATION_VIEW_LABEL } from '@/lib/situation';
import { BET_TYPES, MONEY, SITUATIONS, type BetType, type Money, type Situation } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { DateField } from './DateField';
import { MONEY_OPTION_LABEL } from './moneyStyle';

const TARGET_LABEL: Record<EarnKind, string> = { stake: 'Amount staked (R$)', bets: 'Number of bets', won: 'Bets won', streak: 'Days in a row', deposit: 'Amount deposited (R$)' };

export function MissionForm({ edit, onClose }: { edit?: Mission; onClose(): void }) {
  const { index, saveMission, suggestFor, listFor, defaults, notify } = useApp();
  const today = todayISO();
  const names = useMemo(() => nameIndex({ sport: openAll(index, 'sport'), league: openAll(index, 'league'), market: openAll(index, 'market'), game: openAll(index, 'game') }), [index]);
  const read = useCallback((text: string) => readTask(text, names, today), [names, today]);
  // the boxes and "What to do" fill each other in: src/lib/missionText.ts
  const [opened] = useState(() => newDraft(edit, today, defaults.book, read));
  const [draft, setDraft] = useState(opened);
  const f = useMemo(() => draftBoxes(draft, read), [draft, read]);
  const task = draftTask(draft, read);
  const set = <K extends keyof Boxes>(k: K, v: Boxes[K]) => setDraft((d) => withBox(d, k, v, read));
  const { book, counts, targetKind, target, lossBack, backPct, upTo, sport, league, minOdds, betType, noCashOut, minStake, minLegs, minLegOdds, situation, market, game, gameDate, start, end, startTime, endTime, reward, onlyGame, onlyDate, onlySituation } = f;
  const hypo = paysHypo(f);
  // BT-354: an H$ mission pays in H$ cash or in hypothetical bonus
  const paid = paidWith(f);
  const rewardMoney = paid.money;
  // once claimed it is in the bankroll as it was, whatever the text says now
  const hypoBonus = hypo && edit?.claimEntryId && edit.counts === 'hypothetical' ? !!edit.hypoBonus : paid.hypoBonus;
  const inBonus = rewardMoney === 'bonus' || hypoBonus;
  const claimed = !!edit?.claimEntryId;
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // what was typed is only here: a click beside the window leaves it open, Esc and Cancel ask first
  const [before] = useState(() => JSON.stringify([f, task]));
  const dirty = JSON.stringify([f, task]) !== before;
  const leave = () => {
    if (!dirty || window.confirm('Throw away what you typed?')) onClose();
  };
  const onEscape = useEffectEvent(leave);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);

  // BT-304: no bets, so no boxes about which ones count, and what is typed in them is not saved
  const deposit = !lossBack && targetKind === 'deposit';
  const save = async () => {
    if (saving) return;
    const cond = (text: string) => (deposit ? '' : text.trim());
    if (!book.trim()) return setError('A mission needs a book');
    const t = lossBack ? 0 : parseNumber(target);
    if (t == null || (!lossBack && t <= 0)) return setError('Target must be a number above 0');
    const o = cond(minOdds) ? parseNumber(minOdds) : null;
    if (cond(minOdds) && (o == null || o <= 1)) return setError('Minimum total odds must be a decimal above 1');
    const ms = cond(minStake) ? parseNumber(minStake) : null;
    if (cond(minStake) && (ms == null || ms <= 0)) return setError('Minimum stake must be a number above 0');
    const nl = cond(minLegs) ? parseNumber(minLegs) : null;
    if (cond(minLegs) && (nl == null || nl < 2 || !Number.isInteger(nl))) return setError('The number of selections must be a whole number, 2 or more');
    const lo = cond(minLegOdds) ? parseNumber(minLegOdds) : null;
    if (cond(minLegOdds) && (lo == null || lo <= 1)) return setError("Each selection's odds must be a decimal above 1");
    const gd = cond(gameDate) ? parseDateInput(gameDate) : '';
    if (gd == null) return setError('The game date must be dd/mm/yyyy');
    if (gd && !game.trim()) return setError('Say which game, or take the game date off');
    const s = parseDateInput(start);
    const e = parseDateInput(end);
    if (!s || !e) return setError('Start and end must be dd/mm/yyyy');
    const [st, et] = [startTime, endTime].map((x) => (x.trim() ? parseTimeInput(x) : ''));
    if (st == null || et == null) return setError('The hours must be like 18:00');
    const r = parseNumber(reward);
    if (!lossBack && (r == null || r <= 0)) return setError('Reward must be a number above 0');
    const pct = lossBack ? parseNumber(backPct) : null;
    if (lossBack && (pct == null || pct <= 0 || pct > 100)) return setError('Back % must be a number above 0, up to 100');
    const cap = lossBack && upTo.trim() ? parseNumber(upTo) : null;
    if (lossBack && upTo.trim() && (cap == null || cap <= 0)) return setError('Up to must be a number above 0');
    const od = inBonus && onlyDate.trim() ? parseDateInput(onlyDate) : '';
    if (od == null) return setError('The date of the game the bonus is for must be dd/mm/yyyy');
    const only = inBonus && (onlyGame.trim() || od) ? { game: onlyGame.trim(), date: od, situation: onlySituation } : null;
    // last: it writes itself once the rest is there
    if (!task.trim()) return setError('Say what the mission asks for');
    setSaving(true);
    setError('');
    try {
      await saveMission({ book: book.trim(), counts, task: task.trim(), targetKind: lossBack ? 'loss-back' : targetKind, target: t, sport: sport.trim(), league: league.trim(), minOdds: o, betType: betType || null, noCashOut, minStake: ms, minLegs: nl, minLegOdds: lo, situation, market: market.trim(), game: game.trim(), gameDate: gd, startDate: s, endDate: e, startTime: st || null, endTime: et || null, ...(lossBack ? {} : { rewardAmount: r! }), rewardMoney, hypoBonus, backPct: pct, backUpTo: cap, ...(claimed ? {} : { only }) }, edit?.id);
      notify(edit ? 'Mission saved' : 'Mission added');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const title = edit ? 'Edit mission' : 'New mission';

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-16" onMouseDown={(e) => e.target === e.currentTarget && !dirty && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="card w-full max-w-2xl space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        <div role="radiogroup" aria-label="Kind of mission" className="inline-flex rounded-md border border-zinc-700 p-0.5 text-sm">
          {[false, true].map((on) => (
            <button key={String(on)} type="button" role="radio" aria-checked={lossBack === on} className={`rounded px-3 py-1 ${lossBack === on ? 'bg-emerald-500/20 text-white' : 'text-zinc-400 hover:text-white'}`} title={on ? 'No target: part of what you lose comes back when it ends' : 'Reach a target for a reward'} onClick={() => set('lossBack', on)}>
              {on ? 'Loss-back' : 'Bet to earn'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className={deposit ? '' : 'grid grid-cols-2 gap-3'}>
            <L label="Book *">
              <Autocomplete value={book} onChange={(v) => set('book', v)} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Book" autoFocus={!edit} />
            </L>
            {!deposit && (
              <L label="Bets that count">
                <select className="field" value={counts} onChange={(e) => set('counts', e.target.value as MissionCounts)} aria-label="Bets that count" title="Which bets fill the mission by themselves: a bonus rollover is often played with the bonus itself. Hypothetical: only H$ bets made for it, and they stay out of the bet log">
                  {MISSION_COUNTS.map((c) => (
                    <option key={c} value={c}>
                      {COUNTS_LABEL[c]}
                    </option>
                  ))}
                </select>
              </L>
            )}
          </div>
          <L label={lossBack ? 'Paid in' : 'Reward *'}>
            <div className="flex gap-2">
              {!lossBack && <input className="field" inputMode="decimal" value={reward} onChange={(e) => set('reward', e.target.value)} aria-label="Reward" placeholder="20" />}
              <select className="field w-44" value={hypoBonus ? 'bonus' : rewardMoney} onChange={(e) => set('rewardMoney', e.target.value as Money)} aria-label="Reward money" disabled={hypo && claimed} title={hypo && claimed ? 'It is in the bankroll like this: undo the claim to change it' : undefined}>
                {(hypo ? (['hypothetical', 'bonus'] as const) : MONEY).map((m) => (
                  <option key={m} value={m}>
                    {hypo && m === 'bonus' ? HYPO_BONUS : MONEY_OPTION_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
          </L>
        </div>
        <TaskBox draft={draft} task={task} read={read} today={today} onDraft={setDraft} />
        <div className="grid grid-cols-[4fr_5fr] gap-3">
          {lossBack ? (
            <div className="grid grid-cols-2 gap-3">
              <L label="Back % *">
                <input className="field" inputMode="decimal" value={backPct} onChange={(e) => set('backPct', e.target.value)} aria-label="Back %" placeholder="10" title="Of the net loss on the bets that count" />
              </L>
              <L label={`Up to ${MONEY_SYMBOL[rewardMoney]}`}>
                <input className="field" inputMode="decimal" value={upTo} onChange={(e) => set('upTo', e.target.value)} aria-label="Up to" placeholder="no limit" />
              </L>
            </div>
          ) : (
            <L label="Target *">
              <div className="flex gap-2">
                <select className="field w-52 slim:w-36" value={targetKind} onChange={(e) => set('targetKind', e.target.value as EarnKind)} aria-label="Target type">
                  {(Object.keys(TARGET_LABEL) as EarnKind[]).map((k) => (
                    <option key={k} value={k}>
                      {k === 'stake' && (counts === 'bonus' || hypo) ? `Amount staked (${MONEY_SYMBOL[amountMoney({ counts })]})` : TARGET_LABEL[k]}
                    </option>
                  ))}
                </select>
                <input className="field" inputMode="decimal" value={target} onChange={(e) => set('target', e.target.value)} aria-label="Target" placeholder={targetKind === 'stake' || deposit ? '100' : targetKind === 'streak' ? '3' : '5'} />
              </div>
            </L>
          )}
          <div className="grid grid-cols-2 gap-3">
            <L label="Start">
              <span className="flex gap-1">
                <DateField value={start} onChange={(v) => set('start', v)} aria-label="Start" className="flex-1" />
                <HourBox value={startTime} onChange={(v) => set('startTime', v)} label="Opening hour" title="The hour it starts, like 10:00; empty: the whole day counts. On that day a bet counts by when you saved it in the app." />
              </span>
            </L>
            <L label="End">
              <span className="flex gap-1">
                <DateField value={end} onChange={(v) => set('end', v)} aria-label="End" className="flex-1" />
                <HourBox value={endTime} onChange={(v) => set('endTime', v)} label="Due hour" title="The hour it is due, like 18:00; empty: the whole day counts. On that day a bet counts by when you saved it in the app." />
              </span>
            </L>
          </div>
        </div>
        {!deposit && (
          <fieldset className="grid grid-cols-4 gap-3">
            <legend className="mb-1 text-xs text-zinc-500">Conditions (optional): only bets that meet them count</legend>
            <L label="Sport">
              <Autocomplete value={sport} onChange={(v) => set('sport', v)} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Sport" placeholder="Any sport" />
            </L>
            <L label="League">
              <Autocomplete value={league} onChange={(v) => set('league', v)} getSuggestions={(q) => suggestFor('league', q, sport)} aria-label="League" placeholder="Any league" title="Every selection has this league typed on it" />
            </L>
            <L label="Market">
              <Autocomplete value={market} onChange={(v) => set('market', v)} openList={() => listFor('market', sport, game)} getSuggestions={(q) => suggestFor('market', q, sport, game)} aria-label="Market" placeholder="Any market" />
            </L>
            <L label="Game">
              <Autocomplete value={game} onChange={(v) => set('game', v)} getSuggestions={(q) => suggestFor('game', q, sport)} aria-label="Game" placeholder="Any game" />
            </L>
            <L label="Game date">
              <DateField value={gameDate} onChange={(v) => set('gameDate', v)} aria-label="Game date" placeholder="Any date" title="The date of that game; empty: whatever its date" />
            </L>
            <L label="Pregame or live">
              <select className="field" value={situation} onChange={(e) => set('situation', e.target.value as Situation | '')} aria-label="Pregame or live">
                <option value="">Any</option>
                {SITUATIONS.map((x) => (
                  <option key={x} value={x}>
                    {SITUATION_VIEW_LABEL[x]}
                  </option>
                ))}
              </select>
            </L>
            <L label="Minimum total odds">
              <input className="field" inputMode="decimal" value={minOdds} onChange={(e) => set('minOdds', e.target.value)} aria-label="Minimum total odds" placeholder="No minimum" />
            </L>
            <L label="Minimum stake per bet">
              <input className="field" inputMode="decimal" value={minStake} onChange={(e) => set('minStake', e.target.value)} aria-label="Minimum stake per bet" placeholder="Any stake" title="A bet under it does not count" />
            </L>
            <L label="Bet type">
              <select className="field" value={betType} onChange={(e) => set('betType', e.target.value as BetType | '')} aria-label="Bet type">
                <option value="">Any</option>
                {BET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === 'solo' ? 'Solo' : 'Combination'}
                  </option>
                ))}
              </select>
            </L>
            <L label="At least … selections">
              <input className="field" inputMode="numeric" value={minLegs} onChange={(e) => set('minLegs', e.target.value)} aria-label="At least this many selections" placeholder="No minimum" title="Only combinations with this many selections or more count; a void one is not counted" />
            </L>
            <L label="Each selection at odds">
              <input className="field" inputMode="decimal" value={minLegOdds} onChange={(e) => set('minLegOdds', e.target.value)} aria-label="Each selection at odds" placeholder="No minimum" title="Every selection has these odds or more; one with no odds typed: the bet does not count by itself" />
            </L>
            <label className="col-span-4 flex w-fit items-center gap-2 text-sm text-zinc-300" title="A bet you cash out leaves the mission by itself; one added by hand still counts">
              <input type="checkbox" checked={noCashOut} onChange={(e) => set('noCashOut', e.target.checked)} />
              Cash-outs don&apos;t count
            </label>
          </fieldset>
        )}
        {inBonus && (
          <fieldset className="grid grid-cols-[2fr_1fr_1fr] gap-3" disabled={claimed} title={claimed ? 'The bonus is in the bankroll like this: undo the claim to change it' : undefined}>
            <legend className="mb-1 text-xs text-zinc-500">
              Only to bet on (optional): a bonus for one game only
              {!claimed && !deposit && game.trim() && (
                <button
                  type="button"
                  className="ml-2 text-emerald-400 hover:underline"
                  title="The game in the conditions above"
                  onClick={() => {
                    set('onlyGame', game);
                    set('onlyDate', gameDate);
                  }}
                >
                  the same game
                </button>
              )}
            </legend>
            <L label="Only on">
              <Autocomplete value={onlyGame} onChange={(v) => set('onlyGame', v)} getSuggestions={(q) => suggestFor('game', q, sport)} aria-label="Bonus only on" />
            </L>
            <L label="On the day">
              <DateField value={onlyDate} onChange={(v) => set('onlyDate', v)} aria-label="Bonus day" placeholder="dd/mm/yyyy" title="The date of that game: the bonus is gone the day after" />
            </L>
            <L label="Live / pregame">
              <select className="field" value={onlySituation} onChange={(e) => set('onlySituation', e.target.value as Situation | '')} aria-label="Bonus live or pregame">
                <option value="">Either</option>
                <option value="live">Live only</option>
                <option value="pregame">Pregame only</option>
              </select>
            </L>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={leave}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {edit ? 'Save changes' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

/** "What to do": written from the boxes, or typed and read into them, with the phrasings it reads one click away. */
function TaskBox({ draft, task, read, today, onDraft }: { draft: Draft; task: string; read: Read; today: string; onDraft(d: Draft): void }) {
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const f = draftBoxes(draft, read);
  const filled = filledIn(draft, read);
  const kept = keptByHand(draft, read);
  const unread = notRead(draft, read);
  const option = 'rounded px-2 py-1 text-left text-sm text-zinc-200 hover:bg-zinc-800 hover:text-white';
  return (
    <div
      className="space-y-1"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !help) return;
        // closes the list, not the window
        e.preventDefault();
        e.stopPropagation();
        setHelp(false);
      }}
    >
      <div className="flex items-end gap-2">
        <L label="What to do *" className="flex-1">
          <input ref={box} className="field" value={task} onChange={(e) => onDraft(withText(draft, e.target.value, read))} onBlur={() => onDraft(leftText(draft))} aria-label="What to do" placeholder="fills in from the boxes, or type it and the boxes fill in" maxLength={200} />
        </L>
        <button type="button" className={`btn px-3 ${help ? 'bg-zinc-800' : ''}`} aria-label="Phrasings" aria-expanded={help} title="What you can type here, to click" onClick={() => setHelp((o) => !o)}>
          ?
        </button>
      </div>
      {help && (
        <div className="space-y-2 rounded-md border border-zinc-700 bg-zinc-900 p-2" data-testid="mission-phrasings">
          <div className="flex flex-col">
            {phrasings(f).map((p) => (
              <button
                key={p}
                type="button"
                className={option}
                onClick={() => {
                  onDraft(withPhrase(draft, p, read));
                  box.current?.focus();
                }}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 border-t border-zinc-800 pt-2">
            <span className="px-2 text-xs text-zinc-500">Add</span>
            {addOns(today).map((a) => (
              <button key={a} type="button" className={`${option} border border-zinc-700`} onClick={() => onDraft(withAddOn(draft, a, read))}>
                {a}
              </button>
            ))}
          </div>
        </div>
      )}
      {draft.typed != null && (filled.length > 0 || kept.length > 0 || (unread.length > 0 && !draft.saved)) && (
        <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]" data-testid="mission-read">
          {filled.length > 0 && <>Filled in: {filled.join(' · ')}</>}
          {unread.length > 0 && <span className="block text-amber-300">Not understood: {unread.join(' · ')}</span>}
          {kept.length > 0 && <span className="block text-amber-300">Left as you set it: {kept.join(', ')}</span>}
        </p>
      )}
    </div>
  );
}

/** An hour beside a date; "18" or "18h30" becomes "18:00" or "18:30" when it is left. */
function HourBox({ value, onChange, label, title }: { value: string; onChange(v: string): void; label: string; title: string }) {
  const bad = value.trim() !== '' && !parseTimeInput(value);
  return (
    <input
      className={`field w-[3.25rem] shrink-0 px-1 text-center text-[13px] leading-5 ${bad ? 'border-red-500' : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => onChange(parseTimeInput(value) ?? value)}
      aria-label={label}
      aria-invalid={bad || undefined}
      placeholder="hour"
      title={title}
    />
  );
}

function L({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
