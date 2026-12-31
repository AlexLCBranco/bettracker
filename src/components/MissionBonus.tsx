'use client';

// BT-309: a mission's bonus and the PP batch it was played on: the select of a batch, and the line that says what it paid
// (the mission's card and the Stats tab). BT-311: the same for the bets it was played with, and what is said of a bonus for one
// game only. The rules are src/lib/missionBonus.ts's.

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';
import { normalize } from '@/lib/autocomplete';
import { balanceOf } from '@/lib/bankroll';
import { formatDayMonth, todayISO } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { batchesToTie, betsToTie, bonusesToday, bonusPlay, fitsBonus, limitedBonuses, missionsToTie, remindText } from '@/lib/missionBonus';
import { onlyText, type Mission } from '@/lib/missions';
import { formatMoney, paidByBonus } from '@/lib/money';
import type { PPBatch } from '@/lib/pp';
import type { Bet, Money } from '@/lib/types';

const nameOf = (b: Bet) => (b.betText || betLabel(b) || 'bet').slice(0, 70);

/** "Bonus from mission…" on a batch that uses a bonus. Nothing is drawn when there is none to pick. `batch`: its id once made. */
export function BonusFromField({ book, money, batch = null, value, onChange }: { book: string; money: Money; batch?: string | null; value: string; onChange(id: string, amount: number): void }) {
  const { missions, batches, bets } = useApp();
  const list = missionsToTie(book, batch, missions, batches, bets, money);
  if (!list.length) return null;
  return (
    <label className="flex min-h-9 min-w-0 items-center gap-1.5 text-sm text-zinc-300" title={money === 'hypothetical' ? "The batch's bonus PPs are paid from that hypothetical bonus, and the mission's plus/minus counts what they paid" : "Only a link: the mission's plus/minus then counts what this batch's bonus PPs paid"}>
      <span className="whitespace-nowrap">Bonus from mission</span>
      <select className="field w-72 min-w-0" value={list.some((m) => m.id === value) ? value : ''} onChange={(e) => onChange(e.target.value, list.find((m) => m.id === e.target.value)?.rewardAmount ?? 0)}>
        <option value="">none</option>
        {list.map((m) => (
          <option key={m.id} value={m.id}>
            {`${formatMoney(m.rewardAmount, m.rewardMoney)} · ${m.task}`}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "B$ 25,00 bonus → PP batch of 12 Jan: paid R$ 38,40"; on no batch yet, the select to say which. Nothing for a mission with no bonus claimed. */
export function MissionBonusLine({ mission }: { mission: Mission }) {
  const { missions, batches, bets, saveBatch, saveMission, notify } = useApp();
  const play = bonusPlay(mission, batches, bets);
  if (!play) return null;
  const tie = (b: PPBatch, bonusFrom: string) => {
    const { id, createdAt: _c, updatedAt: _u, ...input } = b;
    void _c;
    void _u;
    // refused or failed: already said, and put back as it was
    void saveBatch({ ...input, bonusFrom }, id).catch(() => undefined);
  };
  const { batch, bets: on } = play;
  const played = (bonusBets: string[]) => void saveMission({ bonusBets }, mission.id).catch((e: Error) => notify(e.message, 'error'));
  const offered = batch || on.length ? [] : batchesToTie(mission, missions, batches);
  const free = batch || on.length ? [] : betsToTie(mission, bets, missions, bets);
  const went = play.state === 'paid' ? <>paid <b className={play.paid > 0 ? 'text-emerald-400' : 'text-zinc-100'}>{formatMoney(play.paid, play.wins)}</b></> : play.state === 'running' ? 'still running' : 'not yet played';
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-300" data-testid="mission-bonus">
      <span>
        <b className={MONEY_TEXT[play.money]}>{formatMoney(play.amount, play.money)}</b> bonus{' '}
        {batch ? (
          <>
            →{' '}
            <Link href={`/pp/${batch.id}`} className="text-emerald-400 hover:underline" title={batch.name}>
              PP batch of {formatDayMonth(batch.placedDate)}
            </Link>
            : {went}
          </>
        ) : on.length ? (
          <>
            →{' '}
            {on.map((b, i) => (
              <span key={b.id}>
                {i > 0 && ', '}
                <Link href={`/?sel=${b.id}`} className="text-emerald-400 hover:underline [overflow-wrap:anywhere]">
                  {nameOf(b)}
                </Link>
              </span>
            ))}
            : {went}
          </>
        ) : (
          'not yet played'
        )}
      </span>
      {on.length > 0 && (
        <button className="text-zinc-500 hover:text-red-300" onClick={() => played([])} title="The bonus was not played with this bet">
          take off
        </button>
      )}
      {free.length > 0 && (
        <select className="field w-56 py-1 text-xs" value="" aria-label="Used on a bet" onChange={(e) => e.target.value && played([e.target.value])}>
          <option value="">Used on a bet…</option>
          {free.map((b) => (
            <option key={b.id} value={b.id}>
              {`${nameOf(b)} · ${formatMoney(b.stake, b.money)} · ${formatDayMonth(b.placedDate)}`}
            </option>
          ))}
        </select>
      )}
      {batch && (
        <button className="text-zinc-500 hover:text-red-300" onClick={() => tie(batch, '')} title="The bonus was not played on this batch">
          take off
        </button>
      )}
      {offered.length > 0 && (
        <select
          className="field w-56 py-1 text-xs"
          value=""
          aria-label="Used on a PP batch"
          onChange={(e) => {
            const b = offered.find((x) => x.id === e.target.value);
            if (b) tie(b, mission.id);
          }}
        >
          <option value="">Used on a PP batch…</option>
          {offered.map((b) => (
            <option key={b.id} value={b.id}>
              {`${b.name} · ${formatDayMonth(b.placedDate)}`}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

/** BT-311: after a save, once: "Played with the mission's bonus?", for a bonus bet a limited bonus can be played on. It stays until it is answered. */
export function BonusAsk() {
  const { bonusSaved, setBonusSaved, missions, entries, batches, bets, saveMission, notify } = useApp();
  const [saving, setSaving] = useState(false);
  const asks = useMemo(() => {
    const some = bets.filter((b) => bonusSaved.includes(b.id));
    if (!some.length) return [];
    return limitedBonuses(missions, entries, batches, bets).flatMap((x) => {
      const mine = betsToTie(x.mission, some, missions, bets);
      return mine.length ? [{ ...x, mine }] : [];
    });
  }, [bonusSaved, missions, entries, batches, bets]);
  if (!asks.length) return null;
  const yes = async ({ mission, mine }: (typeof asks)[number]) => {
    if (saving) return;
    setSaving(true);
    try {
      await saveMission({ bonusBets: mine.map((b) => b.id) }, mission.id);
      setBonusSaved([]);
      notify("Played with the mission's bonus: its card says what it pays");
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div role="status" aria-label="Mission bonus" className="fixed bottom-[7.5rem] left-6 z-50 max-w-[min(34rem,calc(100vw-3rem))] space-y-1 rounded-md border border-amber-600 bg-zinc-900 px-4 py-2 text-sm text-zinc-100 shadow-lg" data-testid="bonus-ask">
      <p>Played with the mission&apos;s bonus?</p>
      {asks.map((x) => (
        <p key={x.mission.id} className="text-xs text-zinc-400 [overflow-wrap:anywhere]">
          <button type="button" className="mr-2 text-sm font-semibold text-amber-300 hover:text-amber-200" disabled={saving} onClick={() => void yes(x)}>
            Yes, {formatMoney(x.amount, x.mission.rewardMoney)}
          </button>
          {x.mission.task} · {onlyText(x.only)}
        </p>
      ))}
      <button type="button" className="text-zinc-400 hover:text-white" disabled={saving} onClick={() => setBonusSaved([])}>
        No
      </button>
    </div>
  );
}

/** BT-311: on the Missions page, on the game's day: "B$ 10,00 bonus to play on Brazil x Chile today, live". */
export function BonusReminders({ openCard }: { openCard(id: string): void }) {
  const { missions, entries, batches, bets } = useApp();
  const list = bonusesToday(limitedBonuses(missions, entries, batches, bets), todayISO());
  if (!list.length) return null;
  return (
    <ul className="space-y-1 rounded-md border border-amber-600/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-100" aria-label="Bonuses to play today" data-testid="bonus-reminders">
      {list.map((x) => (
        <li key={x.mission.id} className="[overflow-wrap:anywhere]">
          <b>{remindText(x)}</b> · {x.mission.book}{' '}
          <button className="text-amber-300 hover:underline" onClick={() => openCard(x.mission.id)}>
            {x.mission.task}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** BT-311: in the bet form, with bonus money at a book: what part of the balance is for one game only. ⚠ when the stake takes from it for another bet; never a block. */
export function BonusLimitHint({ money, hypoBonus, book, stake, legs, date, situation }: { money: Money; hypoBonus?: boolean; book: string; stake: number; legs: Pick<Bet['legs'][number], 'game' | 'sport'>[]; date: string; situation: Bet['situation'] }) {
  const { missions, entries, batches, bets, bankroll } = useApp();
  if (!paidByBonus({ money, hypoBonus })) return null;
  const today = todayISO();
  const list = limitedBonuses(missions, entries, batches, bets).filter((x) => !!x.mission.hypoBonus === !!hypoBonus && x.only.date >= today && normalize(x.mission.book) === normalize(book));
  if (!list.length) return null;
  const typed = legs.some((l) => l.game.trim());
  const other = list.filter((x) => !fitsBonus(x.mission, x.only, { money, hypoBonus, book, legs, gameDate: date, placedDate: date, situation, result: 'pending' } as Bet));
  const free = (balanceOf(bankroll, hypoBonus ? 'hypoBonus' : money, book) ?? 0) - other.reduce((s, x) => s + x.amount, 0);
  const warn = typed && other.length > 0 && stake > free;
  return (
    <p className={`text-xs ${warn ? 'text-amber-300' : 'text-zinc-400'}`} data-testid="bonus-limit">
      {warn && '⚠ '}
      {(warn ? other : list).map((x) => `${formatMoney(x.amount, money)} of it is ${onlyText(x.only)}`).join(' · ')}
    </p>
  );
}
