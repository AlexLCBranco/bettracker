'use client';

// BT-306: "Build" on a mission's card: his picks, the system they are combined in, each combination with its price and its
// stake, and "Log the bets". BT-307: every system is a line, made and priced; one the mission would refuse says why and is not
// to be taken. None is marked as the best. What a system makes and what the mission refuses is src/lib/missionSystem.ts.

import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';
import { autoBankable, tickStarts } from '@/lib/autoBank';
import { copyLegs, type CopySource } from '@/lib/copyBet';
import { formatDate, parseDateInput, todayISO } from '@/lib/dates';
import { MAX_PICKS, PICK_TIERS, SYSTEM_LABEL, SYSTEMS, TIER_LABEL, type BuildDraft, type MissionPick, type PickTier, type System } from '@/lib/missionBuild';
import { buildSystem, picksMissing, systemFigures, systemText, typedPicks, whyNot, withCopiedPicks, type BuiltSystem, type SystemBet } from '@/lib/missionSystem';
import { amountMoney, conditionsText, type Mission } from '@/lib/missions';
import { formatMoney, formatOdds, MONEY_SYMBOL, oddsFromText, parseNumber } from '@/lib/money';
import { SITUATION_VIEW_LABEL } from '@/lib/situation';
import { SITUATIONS, type Situation } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { CopyFromBet } from './CopyFromBet';
import { DateField } from './DateField';
import { FORM_WINDOW, FormBar } from './FormBar';
import { OddsInput } from './OddsInput';
import { useOffPlan } from './OffPlan';
import { useGameNight } from './useGameNight';
import { useRemoved } from './useRemoved';

const newPick = (sport: string): MissionPick => ({ id: crypto.randomUUID(), tier: '', sport, game: '', market: '', selection: '', odds: '' });

interface Props {
  mission: Mission;
  /** What the mission still lacks: the amount to split until one is typed. */
  left: number;
  /** As it was left. */
  draft: BuildDraft | null;
  /** `changed`: the draft is not the one saved on the mission. */
  onClose(draft: BuildDraft, changed: boolean): void;
}

export function MissionBuilder({ mission: m, left, draft: before, onClose }: Props) {
  const { suggestFor, listFor, defaults, createMany, saveMission, undoGroup, recordUndo, notify, appSettings } = useApp();
  const today = todayISO();
  const money = amountMoney(m);
  const [opened] = useState<BuildDraft>(() => {
    const sport = m.sport || defaults.sport;
    return before ?? { picks: [newPick(sport), newPick(sport), newPick(sport)], system: null, sameStake: false, amount: '', situation: m.situation || 'pregame', prices: {} };
  });
  const [raw, setDraft] = useState(opened);
  const [gameDate, setGameDate] = useState(formatDate(today));
  const [busy, setBusy] = useState(false);
  const patch = (p: Partial<BuildDraft>) => setDraft((d) => ({ ...d, ...p }));
  const setPicks = (fn: (picks: MissionPick[]) => MissionPick[]) => setDraft((d) => ({ ...d, picks: fn(d.picks) }));
  const night = useGameNight({ games: typedPicks(raw.picks), gameDate, placedDate: formatDate(today), saved: false, set: setGameDate });
  const { leagueOf, dayOf } = night;
  // BT-301: an empty League box takes its game's league, when that is sure
  const draft = useMemo<BuildDraft>(
    () => ({
      ...raw,
      picks: raw.picks.map((p) => {
        const league = p.league === undefined ? leagueOf(p.game, p.sport) : '';
        return league ? { ...p, league } : p;
      }),
    }),
    [raw, leagueOf],
  );
  const setPick = (i: number, p: Partial<MissionPick>) =>
    // a sport typed goes on to the empty rows under it, as in the bet form
    setPicks((all) => all.map((x, j) => (j === i ? { ...x, ...p } : p.sport !== undefined && j > i && !typedPicks([x]).length ? { ...x, sport: p.sport } : x)));
  const removed = useRemoved<MissionPick>('Pick', (at, pick) => setPicks((all) => all.toSpliced(at, 0, pick)));

  const copyFrom = (from: CopySource): boolean => {
    if (from.kind === 'dutch') return false;
    const picks = withCopiedPicks(raw.picks, copyLegs(from), () => crypto.randomUUID());
    if (!picks) {
      notify(`${MAX_PICKS} picks at most`, 'error');
      return false;
    }
    patch({ picks });
    // the bets are over when their last game is
    const day = from.kind === 'planned' ? from.pick.date : from.bet.gameDate;
    if (!night.held && day > (parseDateInput(gameDate) ?? '')) setGameDate(formatDate(day));
    return true;
  };

  const missing = picksMissing(draft.picks);
  const typedAmount = draft.amount.trim() ? parseNumber(draft.amount) : left;
  const date = parseDateInput(night.value);
  const problem = missing || (typedAmount == null || typedAmount <= 0 ? 'Type the amount to split' : !date ? 'The game date must be dd/mm/yyyy' : '');
  const of = { mission: m, draft, amount: typedAmount ?? 0, today, dayOf: (picks: MissionPick[]) => dayOf(picks) ?? today };
  const built = problem ? [] : SYSTEMS.map((s) => buildSystem(s, of));
  const open = built.find((b) => b.system === draft.system && !b.none);
  // a price typed counts in every system with that bet, taken or not: cleared from here, a system it greyed can be taken again
  const prices = Object.keys(draft.prices).length;
  const refused = open ? whyNot(open) : '';
  const offPlan = useOffPlan(open ? [{ legs: typedPicks(draft.picks), betText: '' }] : [], date ?? today, !!open);

  const close = () => onClose(raw, raw !== opened);
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);

  const setPrice = (key: string, price: string | null) =>
    setDraft((d) => {
      const prices = { ...d.prices };
      if (price == null) delete prices[key];
      else prices[key] = price;
      return { ...d, prices };
    });

  const log = async () => {
    if (busy || !open || refused) return;
    setBusy(true);
    const { system } = open;
    const what = `Logged ${systemText(system, open.bets.length)}`;
    const inputs = open.bets.map(({ input }) => ({ ...input!, source: { kind: 'mission' as const, mission: m.id, system }, bankOnWin: m.counts !== 'hypothetical' && tickStarts(null, appSettings.bankWins) && autoBankable(input!) }));
    const logged = m.build?.logged ?? [];
    // the amount typed was for these bets
    const next: BuildDraft = { ...raw, amount: '' };
    const said = offPlan.said(what);
    try {
      await undoGroup(what, undefined, () =>
        offPlan.take(what, async () => {
          const made = await createMany(offPlan.mark(inputs));
          recordUndo({ label: what, revert: () => saveMission({ build: { draft: raw, logged } }, m.id).catch((e: Error) => notify(e.message, 'error')) });
          // the bets are made: a failure here must not have them logged twice
          await saveMission({ build: { draft: next, logged: [...logged, { system, sameStake: draft.sameStake, picks: typedPicks(draft.picks), at: new Date().toISOString() }] } }, m.id).catch((e: Error) => notify(`The bets are logged, the mission did not keep its picks: ${e.message}`, 'error'));
          return made;
        }),
      );
      notify(said ?? what, 'ok', true);
      onClose(next, false);
    } catch (e) {
      notify((e as Error).message, 'error');
      setBusy(false);
    }
  };

  const conditions = conditionsText(m);
  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Build the bets" className="card w-full max-w-6xl space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Build the bets</h2>
          <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
            {m.book} · {m.task}
            {conditions && ` · Only: ${conditions}`}
          </p>
        </div>
        <div className="space-y-2">
          {draft.picks.map((p, i) => (
            <div key={p.id} className="flex flex-wrap items-end gap-2" data-testid="builder-pick">
              <L label={`Pick ${i + 1}`} className="w-36">
                <select className="field" value={p.tier} onChange={(e) => setPick(i, { tier: e.target.value as PickTier | '' })} aria-label={`Pick ${i + 1} tier`}>
                  <option value="">Tier…</option>
                  {PICK_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {TIER_LABEL[t]}
                    </option>
                  ))}
                </select>
              </L>
              <L label="Sport" className="w-32 grow">
                <Autocomplete value={p.sport} onChange={(sport) => setPick(i, { sport })} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label={`Pick ${i + 1} sport`} />
              </L>
              {m.league && (
                <L label="League" className="w-36 grow">
                  <Autocomplete value={p.league ?? ''} onChange={(league) => setPick(i, { league })} getSuggestions={(q) => suggestFor('league', q, p.sport)} aria-label={`Pick ${i + 1} league`} />
                </L>
              )}
              <L label="Game" className="w-56 grow-[3]">
                <Autocomplete value={p.game} onChange={(game) => setPick(i, { game })} getSuggestions={(q) => suggestFor('game', q, p.sport)} aria-label={`Pick ${i + 1} game`} />
              </L>
              <L label="Market" className="w-36 grow">
                <Autocomplete value={p.market} onChange={(market) => setPick(i, { market })} openList={() => listFor('market', p.sport, p.game)} getSuggestions={(q) => suggestFor('market', q, p.sport, p.game)} aria-label={`Pick ${i + 1} market`} />
              </L>
              <L label="Selection" className="w-56 grow-[3]">
                <Autocomplete value={p.selection} onChange={(selection) => setPick(i, { selection })} getSuggestions={(q) => suggestFor('selection', q, p.sport, p.game)} aria-label={`Pick ${i + 1} selection`} />
              </L>
              <L label="Odds" className="w-24">
                <OddsInput value={p.odds} onChange={(odds) => setPick(i, { odds })} aria-label={`Pick ${i + 1} odds`} />
              </L>
              <button
                type="button"
                className="px-1 py-2 text-zinc-400 hover:text-white"
                aria-label={`Remove pick ${i + 1}`}
                title="Take this pick off"
                onClick={() => {
                  if (typedPicks([p]).length) removed.keep(i, raw.picks[i]!);
                  setPicks((all) => all.toSpliced(i, 1));
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn text-xs" disabled={draft.picks.length >= MAX_PICKS} onClick={() => setPicks((all) => [...all, newPick(all.at(-1)?.sport ?? (m.sport || defaults.sport))])}>
              Add pick
            </button>
            {/* a dutch's splits are not picks to win together */}
            <CopyFromBet noDutches onPick={copyFrom} />
            {removed.line}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <L label={`Amount to split (${MONEY_SYMBOL[money]})`} className="w-40">
            <input className="field tabular-nums" inputMode="decimal" value={draft.amount} onChange={(e) => patch({ amount: e.target.value })} placeholder={String(left)} aria-label="Amount to split" title="Empty: what the mission still lacks" />
          </L>
          <div role="radiogroup" aria-label="Stakes" className="inline-flex rounded-md border border-zinc-700 p-0.5 text-sm">
            {[false, true].map((same) => (
              <button key={String(same)} type="button" role="radio" aria-checked={draft.sameStake === same} className={`rounded px-3 py-1 ${draft.sameStake === same ? 'bg-emerald-500/20 text-white' : 'text-zinc-400 hover:text-white'}`} title={same ? 'The amount divided evenly' : 'Every bet pays the same when it wins: less on the longer odds'} onClick={() => patch({ sameStake: same })}>
                {same ? 'Same stake' : 'Same payout'}
              </button>
            ))}
          </div>
          <L label="Pregame or live" className="w-32">
            <select className="field" value={draft.situation} onChange={(e) => patch({ situation: e.target.value as Situation })} aria-label="Pregame or live">
              {SITUATIONS.map((s) => (
                <option key={s} value={s}>
                  {SITUATION_VIEW_LABEL[s]}
                </option>
              ))}
            </select>
          </L>
          <L label="Game date" className="w-44">
            <DateField value={night.value} onChange={night.change} aria-label="Game date" title="Each bet goes on its own games' day when those are found; a date set here is every bet's" />
            {night.hint}
          </L>
        </div>
        {problem ? (
          <p className="text-sm text-zinc-500" data-testid="builder-problem">
            {problem}
          </p>
        ) : (
          <div className="space-y-2" role="radiogroup" aria-label="System">
            <table className="w-full text-sm" data-testid="builder-systems">
              <thead className="text-left text-xs text-zinc-500">
                <tr>
                  <th className="py-1 font-normal">System</th>
                  <th className="w-16 text-right font-normal">Bets</th>
                  <th className="w-44 text-right font-normal">Stake per bet</th>
                  <th className="w-44 text-right font-normal">A winning bet pays</th>
                  <th className="w-32 text-right font-normal">Every pick wins</th>
                  <th className="w-32 text-right font-normal" title="Exactly one pick loses, the one that costs the most">
                    One pick loses
                  </th>
                </tr>
              </thead>
              <tbody>
                {built.map((b) => (
                  <Offer key={b.system} b={b} money={money} taken={draft.system === b.system} onTake={(system) => patch({ system })} />
                ))}
              </tbody>
            </table>
            {prices > 0 && (
              <p className="text-xs text-zinc-400">
                {prices === 1 ? '1 price typed' : `${prices} prices typed`} over the estimates ·{' '}
                <button type="button" className="text-indigo-200 hover:underline" title="Every bet is at its estimate again" onClick={() => patch({ prices: {} })}>
                  Clear
                </button>
              </p>
            )}
          </div>
        )}
        {open && (
          <table className="w-full text-sm" data-testid="builder-table">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="py-1 font-normal">Bet</th>
                <th className="w-32 font-normal">Odds</th>
                <th className="w-32 text-right font-normal">Stake</th>
                <th className="w-32 text-right font-normal">Pays</th>
              </tr>
            </thead>
            <tbody>
              {open.bets.map((b) => (
                <Row key={b.key} b={b} price={draft.prices[b.key]} money={money} date={date} onPrice={(p) => setPrice(b.key, p)} />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-zinc-800 text-zinc-400">
                <td className="py-1">{systemText(open.system, open.bets.length)}</td>
                <td />
                <td className="text-right tabular-nums" data-testid="builder-total">
                  {formatMoney(typedAmount!, money)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
        <FormBar>
          {offPlan.lines}
          {refused && (
            <p role="alert" className="text-sm text-amber-300" data-testid="builder-refused">
              The mission would not count: {refused}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={close} title="The picks stay here for the next time">
              Close
            </button>
            <button type="button" className="btn btn-primary" disabled={busy || !open || !!refused} onClick={() => void log()}>
              Log the bets
            </button>
          </div>
        </FormBar>
      </div>
    </div>
  );
}

/** What a win pays: on bonus money, real money. */
const paidIn = (money: ReturnType<typeof amountMoney>) => (money === 'bonus' ? 'real' : money);

function Offer({ b, money, taken, onTake }: { b: BuiltSystem; money: ReturnType<typeof amountMoney>; taken: boolean; onTake(system: System): void }) {
  const why = whyNot(b);
  const x = systemFigures(b);
  const range = ([low, high]: [number, number], as: typeof money) => (low === high ? formatMoney(low, as) : `${formatMoney(low, as)} to ${formatMoney(high, as)}`);
  const cell = 'py-1.5 text-right align-top tabular-nums';
  return (
    <tr className={`border-t border-zinc-800 ${why ? 'text-zinc-500' : 'cursor-pointer text-zinc-200 hover:bg-zinc-800/50'} ${taken ? 'bg-emerald-500/10' : ''}`} data-testid="builder-system" data-system={b.system} data-refused={why ? '' : undefined} onClick={() => !why && onTake(b.system)}>
      <td className="py-1.5 pr-3">
        <label className="flex items-baseline gap-2">
          <input type="radio" name="system" checked={taken} disabled={!!why} onChange={() => onTake(b.system)} className="accent-emerald-500" />
          <span>
            {SYSTEM_LABEL[b.system]}
            {why && <span className="block text-xs text-amber-300/90">{why}</span>}
          </span>
        </label>
      </td>
      <td className={cell}>{b.bets.length || '-'}</td>
      <td className={cell}>{x ? range(x.stakes, money) : '-'}</td>
      <td className={cell}>{x ? range(x.pays, paidIn(money)) : '-'}</td>
      <td className={cell}>{x ? formatMoney(x.all, paidIn(money)) : '-'}</td>
      <td className={cell} title={x ? `${x.worst.selection.trim()} loses, every other pick wins` : undefined}>
        {x ? formatMoney(x.oneLost, paidIn(money)) : '-'}
      </td>
    </tr>
  );
}

function Row({ b, price, money, date, onPrice }: { b: SystemBet; price?: string; money: ReturnType<typeof amountMoney>; date: string | null; onPrice(price: string | null): void }) {
  const name = b.picks.map((p) => p.selection.trim()).join(' + ');
  return (
    <tr className="border-t border-zinc-800 align-top" data-testid="builder-bet">
      <td className="py-1.5 pr-3 [overflow-wrap:anywhere]">
        {name}
        {b.gameDate !== date && <span className="ml-2 text-xs text-zinc-500">{formatDate(b.gameDate)}</span>}
        {b.misses.length > 0 && (
          <span className="block text-xs text-amber-300" data-testid="builder-miss">
            {b.misses.join(' · ')}
          </span>
        )}
      </td>
      <td className="py-1.5">
        <OddsInput
          value={price ?? formatOdds(b.estimate)}
          onChange={onPrice}
          onBlur={(_e, v) => {
            // emptied, or what the legs make: it is the estimate again
            if (!v.trim() || oddsFromText(v) === b.estimate) onPrice(null);
          }}
          className="field py-0.5"
          aria-label={`Odds of ${name}`}
        />
        {b.estimated && <span className="text-[11px] text-zinc-500">estimated</span>}
      </td>
      <td className="py-1.5 text-right tabular-nums" data-testid="builder-stake">
        {formatMoney(b.stake, money)}
      </td>
      <td className="py-1.5 text-right tabular-nums" data-testid="builder-pays">
        {formatMoney(b.pays, paidIn(money))}
      </td>
    </tr>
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
