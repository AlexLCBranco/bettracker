'use client';

// BT-76: the Missions page. A bookmaker's task ("bet R$ 100 on NBA for a R$ 20 bonus"), how far along it is from the
// bets already logged, and "Claim" to put its reward into the bankroll once it is done.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { Autocomplete } from '@/components/Autocomplete';
import { DateField } from '@/components/DateField';
import { BonusReminders, MissionBonusLine } from '@/components/MissionBonus';
import { HypoMissionBets } from '@/components/MissionBets';
import { MissionBuilder } from '@/components/MissionBuilder';
import { MissionStats } from '@/components/MissionStats';
import { MONEY_OPTION_LABEL, MONEY_TEXT } from '@/components/moneyStyle';
import { useNow } from '@/components/useNow';
import { useView } from '@/components/useView';
import { addDays, formatDate, parseDateInput, parseTimeInput, todayISO } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { amountMoney, byDue, conditionsText, notCounting, COUNTS_LABEL, countsText, dueText, lossBackText, MISSION_COUNTS, missionProgress, onlyText, ownDeposits, progressText, rewardOf, rewardText, STATE_LABEL, timeLeftText, type Mission, type MissionCounts, type MissionInput, type MissionProgress, type MissionState, type TargetKind } from '@/lib/missions';
import { TIER_LABEL, type BuildDraft, type System } from '@/lib/missionBuild';
import { cardSystems, isFinished } from '@/lib/missionStats';
import { systemText } from '@/lib/missionSystem';
import { formatMoney, formatOdds, MONEY_SYMBOL, ownProfit, parseNumber, profitMoney } from '@/lib/money';
import { SITUATION_VIEW_LABEL } from '@/lib/situation';
import { BET_TYPES, MONEY, RESULT_LABEL, SITUATIONS, type Bet, type BetType, type Money, type Situation } from '@/lib/types';

const STATE_STYLE: Record<MissionState, string> = {
  active: 'bg-sky-400/20 text-sky-200',
  waiting: 'bg-amber-400/20 text-amber-200',
  done: 'bg-emerald-400/20 text-emerald-200',
  claimed: 'bg-zinc-700/60 text-zinc-300',
  nothing: 'bg-zinc-700/60 text-zinc-300',
  expired: 'bg-red-400/20 text-red-200',
};
const STATE_ORDER: MissionState[] = ['done', 'waiting', 'active'];

export default function MissionsPage() {
  const { missions, allBets: bets, entries, loaded, saveMission, notify } = useApp();
  const [form, setForm] = useState<{ edit?: Mission; key: number } | null>(null);
  // BT-306: the mission whose bets are being built, and the picks as each builder was left (the server has them a moment later)
  const [building, setBuilding] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, BuildDraft>>({});
  // BT-308: the Stats tab, the finished cards' fold, and the card a point of the graph was clicked for
  const [tab, setTab] = useView<'missions' | 'stats'>('tab', 'missions');
  const [finished, setFinished] = useView('finished', false);
  const [found, setFound] = useView<string | null>('found', null);
  useEffect(() => {
    if (loaded && tab === 'missions' && found) document.querySelector(`[data-mission-id="${found}"]`)?.scrollIntoView({ block: 'center' });
  }, [loaded, tab, found]);
  const today = todayISO();
  const now = useNow();
  const deposits = useMemo(() => ownDeposits(entries, missions), [entries, missions]);
  const rows = useMemo(
    () =>
      missions
        .map((m) => ({ m, p: missionProgress(m, bets, today, deposits, now) }))
        // what needs something first: done (claim it), then waiting, then active by nearest end (the finished ones have their own order)
        .sort((a, b) => STATE_ORDER.indexOf(a.p.state) - STATE_ORDER.indexOf(b.p.state) || (a.p.state === 'active' ? byDue(a.p, b.p) : b.p.daysLeft - a.p.daysLeft)),
    [missions, bets, today, deposits, now],
  );
  const going = rows.filter((r) => !isFinished(r.p.state));
  const over = rows.filter((r) => isFinished(r.p.state)).sort((a, b) => b.m.endDate.localeCompare(a.m.endDate) || b.m.createdAt.localeCompare(a.m.createdAt));
  const openCard = (id: string) => {
    setTab('missions');
    if (over.some((r) => r.m.id === id)) setFinished(true);
    setFound(id);
  };
  const cards = (list: typeof rows, testId: string) => (
    <div className="grid gap-3 xl:grid-cols-2" data-testid={testId}>
      {list.map(({ m, p }) => (
        <MissionCard key={m.id} m={m} p={p} today={today} found={found === m.id} onEdit={() => setForm({ edit: m, key: Date.now() })} onBuild={() => setBuilding(m.id)} />
      ))}
    </div>
  );
  const built = rows.find((r) => r.m.id === building);
  const leave = (m: Mission, draft: BuildDraft, changed: boolean) => {
    setBuilding(null);
    setDrafts((d) => ({ ...d, [m.id]: draft }));
    if (changed) saveMission({ build: { logged: m.build?.logged ?? [], draft } }, m.id).catch((e: Error) => notify(e.message, 'error'));
  };
  if (!loaded) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Missions</h1>
          <p className="text-sm text-zinc-400">Tasks a bookmaker sets for a bonus. Progress fills by itself from your {countsText(missions)} at that book; claim the reward when it is done.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setForm({ key: Date.now() })}>
          New mission
        </button>
      </div>
      <BonusReminders openCard={openCard} />
      <div role="tablist" aria-label="Missions" className="flex items-center gap-1 border-b border-zinc-800">
        {(['missions', 'stats'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === t ? 'border-emerald-500 font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            onClick={() => {
              if (t === tab) return;
              setTab(t);
              setFound(null);
            }}
          >
            {t === 'missions' ? 'Missions' : 'Stats'}
          </button>
        ))}
      </div>
      {tab === 'stats' ? (
        <MissionStats openCard={openCard} />
      ) : rows.length === 0 ? (
        <section className="card">
          <p className="py-10 text-center text-sm text-zinc-500">No missions yet. Start one with “New mission”.</p>
        </section>
      ) : (
        <>
          {going.length > 0 && cards(going, 'missions')}
          {over.length > 0 && (
            <section className="space-y-3">
              <h2>
                <button className="text-sm font-semibold text-zinc-300 hover:text-white" aria-expanded={finished} onClick={() => setFinished((o) => !o)} data-testid="missions-finished-toggle">
                  {finished ? '▾' : '▸'} Finished <span className="font-normal text-zinc-500">· {over.length}</span>
                </button>
              </h2>
              {finished && cards(over, 'missions-finished')}
            </section>
          )}
        </>
      )}
      {built && <MissionBuilder key={built.m.id} mission={built.m} left={built.p.left} draft={drafts[built.m.id] ?? built.m.build?.draft ?? null} onClose={(draft, changed) => leave(built.m, draft, changed)} />}
      {form && <MissionForm key={form.key} edit={form.edit} onClose={() => setForm(null)} />}
    </div>
  );
}

const betLine = (b: Bet) => `${formatDate(b.placedDate).slice(0, 5)} · ${(b.betText || betLabel(b) || 'bet').slice(0, 70)}`;

function MissionCard({ m, p, today, found, onEdit, onBuild }: { m: Mission; p: MissionProgress<Bet>; today: string; found: boolean; onEdit(): void; onBuild(): void }) {
  const { allBets: bets, saveMission, removeMission, claimMission, unclaimMission, remove, undoGroup, notify } = useApp();
  // BT-312: its bets are nowhere else, so the list is open
  const hypo = m.counts === 'hypothetical';
  const [open, setOpen] = useState(hypo);
  const broken = useMemo(() => notCounting(m, bets).length, [m, bets]);
  const made = useMemo(() => (hypo ? bets.filter((b) => b.money === 'hypothetical' && b.source?.kind === 'mission' && b.source.mission === m.id) : []), [hypo, m.id, bets]);
  const [deleting, setDeleting] = useState(false);
  const systems = useMemo(() => cardSystems(m, bets), [m, bets]);
  const [shown, setShown] = useState<System | null>(found ? (systems[0]?.system ?? null) : null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const conditions = conditionsText(m);
  const reward = formatMoney(rewardOf(m, p), m.rewardMoney);
  const counting = new Set(p.bets.map((b) => b.id));
  const removed = bets.filter((b) => m.removed.includes(b.id));
  // bets to add by hand: this book's first, newest first (the list is long otherwise)
  const candidates = useMemo(() => {
    const rest = bets.filter((b) => !counting.has(b.id) && !m.removed.includes(b.id));
    const here = rest.filter((b) => b.book.trim().toLowerCase() === m.book.trim().toLowerCase());
    return [...here, ...rest.filter((b) => !here.includes(b))].slice(0, 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets, m, p.bets.length]);

  const patch = (input: Partial<MissionInput>) => saveMission(input, m.id).catch((e: Error) => notify(e.message, 'error'));
  const takeOff = (id: string) => patch({ added: m.added.filter((x) => x !== id), removed: [...m.removed.filter((x) => x !== id), id] });
  const putBack = (id: string) => patch({ removed: m.removed.filter((x) => x !== id) });
  const add = (id: string) => {
    setPick('');
    return patch({ added: [...m.added.filter((x) => x !== id), id], removed: m.removed.filter((x) => x !== id) });
  };
  const run = async (fn: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      notify(done);
    } catch {
      // the error is already shown
    } finally {
      setBusy(false);
    }
  };

  // BT-312: with the mission gone, its bets are ordinary bets of the log again
  const deleteIt = (withBets: boolean) => {
    const label = `Deleted mission: ${m.task.slice(0, 60)}`;
    return run(
      () => (withBets ? undoGroup(`${label}, with its bets`, undefined, async () => void (await Promise.all([...made.map((b) => remove(b.id)), removeMission(m)]))) : removeMission(m)),
      withBets ? `${label}, with its bets` : label,
    );
  };

  return (
    <section className={`card space-y-2 p-4 ${found ? 'ring-1 ring-sky-400/60' : ''}`} data-found={found || undefined} data-testid="mission" data-mission-id={m.id} data-state={p.state}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-1.5 text-[10px] font-bold uppercase leading-4 tracking-wide ${STATE_STYLE[p.state]}`} data-testid="mission-state">
              {STATE_LABEL[p.state]}
            </span>
            <span className="text-sm font-semibold text-zinc-100">{m.book}</span>
            <span className="text-xs text-zinc-500" data-testid="mission-dates">
              {formatDate(m.startDate)}
              {m.startTime && ` ${m.startTime}`} {m.endTime ? `· ${dueText(m, today)}` : `to ${formatDate(m.endDate)}`}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-200 [overflow-wrap:anywhere]" data-testid="mission-task">
            {m.task}
          </p>
          <p className="text-xs text-zinc-500">
            {conditions ? `Only: ${conditions} · ` : ''}Reward <span className={`font-semibold ${MONEY_TEXT[m.rewardMoney] || 'text-zinc-200'}`}>{rewardText(m)}</span>
            {m.only && ` · ${onlyText(m.only)}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {p.state === 'active' && m.targetKind === 'stake' && (
            <button className="btn text-xs" onClick={onBuild} title="Make this mission's combinations out of your picks, with the stakes worked out">
              Build
            </button>
          )}
          {p.state === 'done' && (
            <button className="btn btn-primary" disabled={busy} onClick={() => void run(() => claimMission(m), `Claimed: ${reward} into the bankroll at ${m.book}`)} title="Put the reward into the bankroll (once; Ctrl+Z undoes)">
              Claim
            </button>
          )}
          {p.state === 'claimed' && (
            <button className="btn text-xs" disabled={busy} onClick={() => void run(() => unclaimMission(m), 'Claim undone: the reward is out of the bankroll')} title="Take the reward out of the bankroll again">
              Undo claim
            </button>
          )}
          <button className="rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white" aria-label="Edit mission" title="Edit" onClick={onEdit}>
            ✎
          </button>
          <button className="rounded px-1.5 py-0.5 text-xs text-red-300 hover:bg-zinc-800" aria-label="Delete mission" title="Delete (Ctrl+Z undoes)" onClick={() => (made.length ? setDeleting(true) : void deleteIt(false))}>
            🗑
          </button>
        </div>
      </div>
      {deleting && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-red-400/40 px-2 py-1.5 text-xs" role="group" aria-label="Delete mission: its bets" data-testid="mission-ask-delete">
          <span className="text-zinc-200">
            {made.length === 1 ? 'Its bet is' : `Its ${made.length} bets are`} not in the bet log. What becomes of {made.length === 1 ? 'it' : 'them'}?
          </span>
          <button className="btn py-1 text-xs" disabled={busy} onClick={() => void deleteIt(false)}>
            Back in the log
          </button>
          <button className="btn py-1 text-xs text-red-300" disabled={busy} onClick={() => void deleteIt(true)}>
            Delete with it
          </button>
          <button className="text-zinc-400 hover:text-white" onClick={() => setDeleting(false)}>
            Cancel
          </button>
        </div>
      )}
      <div>
        {!p.back && (
          <div className="h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuemin={0} aria-valuemax={m.target} aria-valuenow={Math.min(p.value, m.target)} aria-label="Mission progress">
            <div className={`h-full rounded-full ${p.state === 'expired' ? 'bg-red-400/70' : p.ratio >= 1 ? 'bg-emerald-400' : 'bg-sky-400'}`} style={{ width: `${p.ratio * 100}%` }} />
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="tabular-nums text-zinc-200" data-testid="mission-progress">
            {p.back ? lossBackText(m, { state: p.state, back: p.back }) : progressText(m, p)}
            {p.keepToday && <span className="text-amber-300"> · bet today to keep it</span>}
            {p.state !== 'claimed' && ` · ${timeLeftText(p, m, today)}`}
          </span>
          {m.targetKind !== 'deposit' && (
            <button className="text-zinc-400 hover:text-white" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="mission-bets-toggle">
              {open ? '▾' : '▸'} {p.bets.length} {p.bets.length === 1 ? 'bet counts' : 'bets count'}
              {broken > 0 && ` · ${broken} ${broken === 1 ? 'does' : 'do'} not`}
            </button>
          )}
        </div>
      </div>
      <MissionBonusLine mission={m} />
      {systems.map(({ system, bets: made, picks }) => (
        <div key={system} className="text-xs" data-testid="mission-system">
          <button className="text-zinc-300 hover:text-white" aria-expanded={shown === system} onClick={() => setShown((s) => (s === system ? null : system))}>
            {shown === system ? '▾' : '▸'} {systemText(system, made)}
          </button>
          {shown === system && picks.length > 0 && (
            <ul className="mt-1 space-y-0.5" aria-label="Picks">
              {picks.map(({ pick: x, odds, result }) => (
                <li key={`${x.id} ${x.selection}`} className="flex items-start justify-between gap-2" data-testid="mission-system-pick">
                  <span className="min-w-0 text-zinc-200 [overflow-wrap:anywhere]">
                    {x.tier && <span className="text-zinc-500">{TIER_LABEL[x.tier]} · </span>}
                    {x.selection}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className={result === 'won' ? 'text-emerald-300' : result === 'lost' ? 'text-red-300' : 'text-zinc-500'}>{result ? RESULT_LABEL[result] : 'No bet left'}</span>
                    <span className="text-zinc-400">{formatOdds(odds)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {shown === system && made.length > 0 && (
            <ul className="mt-1 space-y-0.5 border-t border-zinc-800 pt-1" aria-label="Bets">
              {made.map((b) => (
                <li key={b.id} className="flex items-start justify-between gap-2" data-testid="mission-system-bet">
                  <span className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">{b.betText || betLabel(b)}</span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className={b.result === 'won' ? 'text-emerald-300' : 'text-zinc-500'}>{RESULT_LABEL[b.result]}</span>
                    <span className="text-zinc-400">{formatOdds(b.odds)}</span>
                    <span className={MONEY_TEXT[b.money]}>{formatMoney(b.stake, b.money)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {open && hypo && <HypoMissionBets mission={m} counting={p.bets} />}
      {open && !hypo && m.targetKind !== 'deposit' && (
        <div className="space-y-2 border-t border-zinc-800 pt-2 text-xs" data-testid="mission-bets">
          {p.bets.length === 0 && <p className="text-zinc-500">No bet counts yet.</p>}
          <ul className="space-y-0.5">
            {p.bets.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2" data-testid="mission-bet">
                <span className="min-w-0 truncate text-zinc-300">
                  {betLine(b)}
                  {m.added.includes(b.id) && <span className="ml-1 text-zinc-500">(added by hand)</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {(m.targetKind === 'won' || p.back) && (
                    <span className={b.result === 'won' ? 'text-emerald-300' : 'text-zinc-500'} data-testid="mission-bet-result">
                      {RESULT_LABEL[b.result]}
                    </span>
                  )}
                  {/* BT-305: what the bets made, which is what comes back */}
                  <span className={`tabular-nums ${MONEY_TEXT[b.money]}`}>{p.back && b.result !== 'pending' ? formatMoney(ownProfit(b), profitMoney(b.money), true) : formatMoney(b.stake, b.money)}</span>
                  <button className="text-zinc-500 hover:text-red-300" onClick={() => void takeOff(b.id)} title="This bet does not count toward the mission">
                    take off
                  </button>
                </span>
              </li>
            ))}
            {removed.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 text-zinc-600" data-testid="mission-bet-removed">
                <span className="min-w-0 truncate line-through">{betLine(b)}</span>
                <button className="shrink-0 text-zinc-500 hover:text-emerald-300" onClick={() => void putBack(b.id)} title="Let the mission's rule decide again">
                  put back
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <select className="field min-w-0 flex-1 py-1 text-xs" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Bet to add by hand">
              <option value="">Add a bet by hand…</option>
              {candidates.map((b) => (
                <option key={b.id} value={b.id}>
                  {`${betLine(b)} · ${b.book} · ${formatMoney(b.stake, b.money)}`}
                </option>
              ))}
            </select>
            <button className="btn py-1 text-xs" disabled={!pick} onClick={() => void add(pick)}>
              Add
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

type EarnKind = Exclude<TargetKind, 'loss-back'>;
const TARGET_LABEL: Record<EarnKind, string> = { stake: 'Amount staked (R$)', bets: 'Number of bets', won: 'Bets won', streak: 'Days in a row', deposit: 'Amount deposited (R$)' };

function MissionForm({ edit, onClose }: { edit?: Mission; onClose(): void }) {
  const { saveMission, suggestFor, listFor, defaults, notify } = useApp();
  const today = todayISO();
  const [book, setBook] = useState(edit?.book ?? defaults.book ?? '');
  const [counts, setCounts] = useState<MissionCounts>(edit?.counts ?? 'real');
  const [task, setTask] = useState(edit?.task ?? '');
  const [targetKind, setTargetKind] = useState<EarnKind>(edit && edit.targetKind !== 'loss-back' ? edit.targetKind : 'stake');
  const [target, setTarget] = useState(edit?.target ? String(edit.target) : '');
  // BT-305: no target: part of what he lost comes back when it ends
  const [lossBack, setLossBack] = useState(edit?.targetKind === 'loss-back');
  const [backPct, setBackPct] = useState(edit?.backPct != null ? String(edit.backPct) : '');
  const [upTo, setUpTo] = useState(edit?.backUpTo != null ? String(edit.backUpTo) : '');
  const [sport, setSport] = useState(edit?.sport ?? '');
  const [league, setLeague] = useState(edit?.league ?? '');
  const [minOdds, setMinOdds] = useState(edit?.minOdds != null ? String(edit.minOdds) : '');
  const [betType, setBetType] = useState<BetType | ''>(edit?.betType ?? '');
  const [noCashOut, setNoCashOut] = useState(edit?.noCashOut ?? false);
  const [minStake, setMinStake] = useState(edit?.minStake != null ? String(edit.minStake) : '');
  const [minLegs, setMinLegs] = useState(edit?.minLegs != null ? String(edit.minLegs) : '');
  const [minLegOdds, setMinLegOdds] = useState(edit?.minLegOdds != null ? String(edit.minLegOdds) : '');
  const [situation, setSituation] = useState<Situation | ''>(edit?.situation ?? '');
  const [market, setMarket] = useState(edit?.market ?? '');
  const [game, setGame] = useState(edit?.game ?? '');
  const [gameDate, setGameDate] = useState(edit?.gameDate ? formatDate(edit.gameDate) : '');
  const [start, setStart] = useState(formatDate(edit?.startDate ?? today));
  const [end, setEnd] = useState(formatDate(edit?.endDate ?? addDays(today, 7)));
  // BT-310: an hour on each, or the whole day
  const [startTime, setStartTime] = useState(edit?.startTime ?? '');
  const [endTime, setEndTime] = useState(edit?.endTime ?? '');
  const [reward, setReward] = useState(edit?.rewardAmount ? String(edit.rewardAmount) : '');
  const [rewardPick, setRewardMoney] = useState<Money>(edit?.rewardMoney ?? 'bonus');
  // BT-312: a hypothetical mission pays in H$ (a deposit has no bets, so never that)
  const hypo = counts === 'hypothetical' && (lossBack || targetKind !== 'deposit');
  const rewardMoney = hypo ? 'hypothetical' : rewardPick;
  // BT-311: a bonus for one game only. Once claimed it is in the bankroll that way: undo the claim to change it
  const [onlyGame, setOnlyGame] = useState(edit?.only?.game ?? '');
  const [onlyDate, setOnlyDate] = useState(edit?.only ? formatDate(edit.only.date) : '');
  const [onlySituation, setOnlySituation] = useState<Situation | ''>(edit?.only?.situation ?? '');
  const claimed = !!edit?.claimEntryId;
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  // BT-304: no bets, so no boxes about which ones count, and what is typed in them is not saved
  const deposit = !lossBack && targetKind === 'deposit';
  const save = async () => {
    if (saving) return;
    const cond = (text: string) => (deposit ? '' : text.trim());
    if (!book.trim()) return setError('A mission needs a book');
    if (!task.trim()) return setError('Say what the mission asks for');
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
    const od = rewardMoney === 'bonus' && onlyDate.trim() ? parseDateInput(onlyDate) : '';
    if (od == null) return setError('The date of the game the bonus is for must be dd/mm/yyyy');
    const only = rewardMoney === 'bonus' && (onlyGame.trim() || od) ? { game: onlyGame.trim(), date: od, situation: onlySituation } : null;
    setSaving(true);
    setError('');
    try {
      await saveMission({ book: book.trim(), counts, task: task.trim(), targetKind: lossBack ? 'loss-back' : targetKind, target: t, sport: sport.trim(), league: league.trim(), minOdds: o, betType: betType || null, noCashOut, minStake: ms, minLegs: nl, minLegOdds: lo, situation, market: market.trim(), game: game.trim(), gameDate: gd, startDate: s, endDate: e, startTime: st || null, endTime: et || null, ...(lossBack ? {} : { rewardAmount: r! }), rewardMoney, backPct: pct, backUpTo: cap, ...(claimed ? {} : { only }) }, edit?.id);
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
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-16" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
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
            <button key={String(on)} type="button" role="radio" aria-checked={lossBack === on} className={`rounded px-3 py-1 ${lossBack === on ? 'bg-emerald-500/20 text-white' : 'text-zinc-400 hover:text-white'}`} title={on ? 'No target: part of what you lose comes back when it ends' : 'Reach a target for a reward'} onClick={() => setLossBack(on)}>
              {on ? 'Loss-back' : 'Bet to earn'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className={deposit ? '' : 'grid grid-cols-2 gap-3'}>
            <L label="Book *">
              <Autocomplete value={book} onChange={setBook} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Book" autoFocus={!edit} />
            </L>
            {!deposit && (
              <L label="Bets that count">
                <select className="field" value={counts} onChange={(e) => setCounts(e.target.value as MissionCounts)} aria-label="Bets that count" title="Which bets fill the mission by themselves: a bonus rollover is often played with the bonus itself. Hypothetical: only H$ bets made for it, and they stay out of the bet log">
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
              {!lossBack && <input className="field" inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} aria-label="Reward" placeholder="20" />}
              <select className="field w-44" value={rewardMoney} onChange={(e) => setRewardMoney(e.target.value as Money)} aria-label="Reward money" disabled={hypo} title={hypo ? 'A hypothetical mission pays in H$' : undefined}>
                {MONEY.map((m) => (
                  <option key={m} value={m}>
                    {MONEY_OPTION_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
          </L>
        </div>
        <L label="What to do *">
          <input className="field" value={task} onChange={(e) => setTask(e.target.value)} aria-label="What to do" placeholder={lossBack ? 'lose this week, get 10% back' : 'bet R$ 100 on NBA for a R$ 20 bonus'} maxLength={200} />
        </L>
        <div className="grid grid-cols-[4fr_5fr] gap-3">
          {lossBack ? (
            <div className="grid grid-cols-2 gap-3">
              <L label="Back % *">
                <input className="field" inputMode="decimal" value={backPct} onChange={(e) => setBackPct(e.target.value)} aria-label="Back %" placeholder="10" title="Of the net loss on the bets that count" />
              </L>
              <L label={`Up to ${MONEY_SYMBOL[rewardMoney]}`}>
                <input className="field" inputMode="decimal" value={upTo} onChange={(e) => setUpTo(e.target.value)} aria-label="Up to" placeholder="no limit" />
              </L>
            </div>
          ) : (
            <L label="Target *">
              <div className="flex gap-2">
                <select className="field w-52" value={targetKind} onChange={(e) => setTargetKind(e.target.value as EarnKind)} aria-label="Target type">
                  {(Object.keys(TARGET_LABEL) as EarnKind[]).map((k) => (
                    <option key={k} value={k}>
                      {k === 'stake' && (counts === 'bonus' || hypo) ? `Amount staked (${MONEY_SYMBOL[amountMoney({ counts })]})` : TARGET_LABEL[k]}
                    </option>
                  ))}
                </select>
                <input className="field" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target" placeholder={targetKind === 'stake' || deposit ? '100' : targetKind === 'streak' ? '3' : '5'} />
              </div>
            </L>
          )}
          <div className="grid grid-cols-2 gap-3">
            <L label="Start">
              <span className="flex gap-1">
                <DateField value={start} onChange={setStart} aria-label="Start" className="flex-1" />
                <HourBox value={startTime} onChange={setStartTime} label="Opening hour" title="The hour it starts, like 10:00; empty: the whole day counts. On that day a bet counts by when you saved it in the app." />
              </span>
            </L>
            <L label="End">
              <span className="flex gap-1">
                <DateField value={end} onChange={setEnd} aria-label="End" className="flex-1" />
                <HourBox value={endTime} onChange={setEndTime} label="Due hour" title="The hour it is due, like 18:00; empty: the whole day counts. On that day a bet counts by when you saved it in the app." />
              </span>
            </L>
          </div>
        </div>
        {!deposit && (
          <fieldset className="grid grid-cols-4 gap-3">
            <legend className="mb-1 text-xs text-zinc-500">Conditions (optional): only bets that meet them count</legend>
            <L label="Sport">
              <Autocomplete value={sport} onChange={setSport} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Sport" />
            </L>
            <L label="League">
              <Autocomplete value={league} onChange={setLeague} getSuggestions={(q) => suggestFor('league', q, sport)} aria-label="League" title="Every selection has this league typed on it" />
            </L>
            <L label="Market">
              <Autocomplete value={market} onChange={setMarket} openList={() => listFor('market', sport, game)} getSuggestions={(q) => suggestFor('market', q, sport, game)} aria-label="Market" />
            </L>
            <L label="Game">
              <Autocomplete value={game} onChange={setGame} getSuggestions={(q) => suggestFor('game', q, sport)} aria-label="Game" />
            </L>
            <L label="Game date">
              <DateField value={gameDate} onChange={setGameDate} aria-label="Game date" placeholder="any" title="The date of that game; empty: whatever its date" />
            </L>
            <L label="Pregame or live">
              <select className="field" value={situation} onChange={(e) => setSituation(e.target.value as Situation | '')} aria-label="Pregame or live">
                <option value="">Any</option>
                {SITUATIONS.map((x) => (
                  <option key={x} value={x}>
                    {SITUATION_VIEW_LABEL[x]}
                  </option>
                ))}
              </select>
            </L>
            <L label="Minimum total odds">
              <input className="field" inputMode="decimal" value={minOdds} onChange={(e) => setMinOdds(e.target.value)} aria-label="Minimum total odds" placeholder="1.5" />
            </L>
            <L label="Minimum stake per bet">
              <input className="field" inputMode="decimal" value={minStake} onChange={(e) => setMinStake(e.target.value)} aria-label="Minimum stake per bet" placeholder="10" title="A bet under it does not count" />
            </L>
            <L label="Bet type">
              <select className="field" value={betType} onChange={(e) => setBetType(e.target.value as BetType | '')} aria-label="Bet type">
                <option value="">Any</option>
                {BET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === 'solo' ? 'Solo' : 'Combination'}
                  </option>
                ))}
              </select>
            </L>
            <L label="At least … selections">
              <input className="field" inputMode="numeric" value={minLegs} onChange={(e) => setMinLegs(e.target.value)} aria-label="At least this many selections" placeholder="3" title="Only combinations with this many selections or more count; a void one is not counted" />
            </L>
            <L label="Each selection at odds">
              <input className="field" inputMode="decimal" value={minLegOdds} onChange={(e) => setMinLegOdds(e.target.value)} aria-label="Each selection at odds" placeholder="1.4" title="Every selection has these odds or more; one with no odds typed: the bet does not count by itself" />
            </L>
            <label className="col-span-4 flex w-fit items-center gap-2 text-sm text-zinc-300" title="A bet you cash out leaves the mission by itself; one added by hand still counts">
              <input type="checkbox" checked={noCashOut} onChange={(e) => setNoCashOut(e.target.checked)} />
              Cash-outs don&apos;t count
            </label>
          </fieldset>
        )}
        {rewardMoney === 'bonus' && (
          <fieldset className="grid grid-cols-[2fr_1fr_1fr] gap-3" disabled={claimed} title={claimed ? 'The bonus is in the bankroll like this: undo the claim to change it' : undefined}>
            <legend className="mb-1 text-xs text-zinc-500">
              Only to bet on (optional): a bonus for one game only
              {!claimed && !deposit && game.trim() && (
                <button
                  type="button"
                  className="ml-2 text-emerald-400 hover:underline"
                  title="The game in the conditions above"
                  onClick={() => {
                    setOnlyGame(game);
                    setOnlyDate(gameDate);
                  }}
                >
                  the same game
                </button>
              )}
            </legend>
            <L label="Only on">
              <Autocomplete value={onlyGame} onChange={setOnlyGame} getSuggestions={(q) => suggestFor('game', q, sport)} aria-label="Bonus only on" />
            </L>
            <L label="On the day">
              <DateField value={onlyDate} onChange={setOnlyDate} aria-label="Bonus day" placeholder="dd/mm/yyyy" title="The date of that game: the bonus is gone the day after" />
            </L>
            <L label="Live / pregame">
              <select className="field" value={onlySituation} onChange={(e) => setOnlySituation(e.target.value as Situation | '')} aria-label="Bonus live or pregame">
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
          <button type="button" className="btn" onClick={onClose}>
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

function L({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
