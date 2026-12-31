'use client';

// BT-76: the Missions page. A bookmaker's task ("bet R$ 100 on NBA for a R$ 20 bonus"), how far along it is from the
// bets already logged, and "Claim" to put its reward into the bankroll once it is done.

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { BonusReminders, MissionBonusLine } from '@/components/MissionBonus';
import { HypoMissionBets } from '@/components/MissionBets';
import { MissionBetRow } from '@/components/MissionBetRow';
import { MissionBuilder } from '@/components/MissionBuilder';
import { MissionCopy } from '@/components/MissionCopy';
import { MissionForm } from '@/components/MissionForm';
import { MissionStats } from '@/components/MissionStats';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { useNow } from '@/components/useNow';
import { useView } from '@/components/useView';
import { formatDate, todayISO } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { byDue, conditionsText, notCounting, countsText, dueText, lossBackText, missionProgress, onlyText, ownDeposits, progressText, rewardOf, rewardText, STATE_LABEL, timeLeftText, type Mission, type MissionInput, type MissionProgress, type MissionState } from '@/lib/missions';
import { TIER_LABEL, type BuildDraft, type System } from '@/lib/missionBuild';
import { cardMoney, cardSystems, isFinished, missionRuns, type CardAmount, type MissionRun } from '@/lib/missionStats';
import { systemText } from '@/lib/missionSystem';
import { formatMoney, formatOdds, ownProfit, profitMoney } from '@/lib/money';
import { RESULT_LABEL, type Bet } from '@/lib/types';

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
  const { missions, allBets: bets, entries, batches, loaded, saveMission, notify } = useApp();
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
  // BT-356: the runs of the Stats tab, so that a card and the Stats say the same
  const runs = useMemo(() => new Map(missionRuns(missions, bets, today, entries, missions, batches, now).map((r) => [r.mission.id, r])), [missions, bets, today, entries, batches, now]);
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
        <MissionCard key={m.id} m={m} p={p} run={runs.get(m.id)} today={today} found={found === m.id} onEdit={() => setForm({ edit: m, key: Date.now() })} onBuild={() => setBuilding(m.id)} />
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

const Signed = ({ of }: { of: CardAmount[] }) =>
  of.map(({ money, amount }) => (
    <b key={money} className={`ml-1 whitespace-nowrap ${amount > 0 ? 'text-emerald-400' : amount < 0 ? 'text-red-400' : 'text-zinc-100'}`}>
      {formatMoney(amount, money, true)}
    </b>
  ));

/** BT-356: "Bets +H$ 614,16 · with the bonus +H$ 1.614,16". A bonus not played yet is said by the bonus's own line. */
function CardMoney({ run }: { run: MissionRun }) {
  const { net, plus } = cardMoney(run);
  if (!net && !plus) return null;
  return (
    <span className="tabular-nums text-zinc-400" title="What its settled bets made, as in the Stats. A bet that counts for two missions is added once, on one of them." data-testid="mission-net">
      {net && (
        <span data-testid="mission-net-bets">
          Bets
          <Signed of={net} />
        </span>
      )}
      {net && plus && ' · '}
      {plus && (
        <span data-testid="mission-net-plus">
          with the bonus
          <Signed of={plus} />
        </span>
      )}
    </span>
  );
}

function MissionCard({ m, p, run: stats, today, found, onEdit, onBuild }: { m: Mission; p: MissionProgress<Bet>; run: MissionRun | undefined; today: string; found: boolean; onEdit(): void; onBuild(): void }) {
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
  const [copying, setCopying] = useState(false);
  const [busy, setBusy] = useState(false);
  const conditions = conditionsText(m);
  const reward = `${formatMoney(rewardOf(m, p), m.rewardMoney)}${m.hypoBonus ? ' bonus' : ''}`;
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
          {/* BT-352: an H$ mission only: a copy of a real or bonus bet would be in the log twice */}
          {hypo && p.state !== 'claimed' && m.targetKind !== 'deposit' && (
            <button className="btn text-xs" onClick={() => setCopying(true)} title="Put bets and dutches you already logged on this mission, each with its own stake">
              Add logged bets…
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
      {copying && <MissionCopy mission={m} left={p.left} onClose={() => setCopying(false)} />}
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
          {stats && m.targetKind !== 'deposit' && <CardMoney run={stats} />}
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
                <MissionBetRow
                  key={b.id}
                  bet={b}
                  testId="mission-system-bet"
                  name={b.betText || betLabel(b)}
                  right={
                    <span className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className={b.result === 'won' ? 'text-emerald-300' : 'text-zinc-500'}>{RESULT_LABEL[b.result]}</span>
                      <span className="text-zinc-400">{formatOdds(b.odds)}</span>
                      <span className={MONEY_TEXT[b.money]}>{formatMoney(b.stake, b.money)}</span>
                    </span>
                  }
                />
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
              <MissionBetRow
                key={b.id}
                bet={b}
                testId="mission-bet"
                name={
                  <>
                    {betLine(b)}
                    {m.added.includes(b.id) && <span className="ml-1 text-zinc-500">(added by hand)</span>}
                  </>
                }
                right={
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
                }
              />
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
