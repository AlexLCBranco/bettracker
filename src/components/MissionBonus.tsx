'use client';

// BT-309: a mission's bonus and the PP batch it was played on: the select of a batch, and the line that says what it paid
// (the mission's card and the Stats tab). The rules are src/lib/missionBonus.ts's.

import Link from 'next/link';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';
import { formatDayMonth } from '@/lib/dates';
import { batchesToTie, bonusPlay, missionsToTie } from '@/lib/missionBonus';
import type { Mission } from '@/lib/missions';
import { formatMoney } from '@/lib/money';
import type { PPBatch } from '@/lib/pp';

/** "Bonus from mission…" on a batch that uses a bonus. Nothing is drawn when there is none to pick. `batch`: its id once made. */
export function BonusFromField({ book, batch = null, value, onChange }: { book: string; batch?: string | null; value: string; onChange(id: string): void }) {
  const { missions, batches } = useApp();
  const list = missionsToTie(book, batch, missions, batches);
  if (!list.length) return null;
  return (
    <label className="flex min-h-9 min-w-0 items-center gap-1.5 text-sm text-zinc-300" title="Only a link: the mission's plus/minus then counts what this batch's bonus PPs paid">
      <span className="whitespace-nowrap">Bonus from mission</span>
      <select className="field w-72 min-w-0" value={list.some((m) => m.id === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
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
  const { missions, batches, saveBatch } = useApp();
  const play = bonusPlay(mission, batches);
  if (!play) return null;
  const tie = (b: PPBatch, bonusFrom: string) => {
    const { id, createdAt: _c, updatedAt: _u, ...input } = b;
    void _c;
    void _u;
    // refused or failed: already said, and put back as it was
    void saveBatch({ ...input, bonusFrom }, id).catch(() => undefined);
  };
  const { batch } = play;
  const offered = batch ? [] : batchesToTie(mission, missions, batches);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-300" data-testid="mission-bonus">
      <span>
        <b className={MONEY_TEXT.bonus}>{formatMoney(play.amount, 'bonus')}</b> bonus{' '}
        {batch ? (
          <>
            →{' '}
            <Link href={`/pp/${batch.id}`} className="text-emerald-400 hover:underline" title={batch.name}>
              PP batch of {formatDayMonth(batch.placedDate)}
            </Link>
            : {play.state === 'paid' ? <>paid <b className={play.paid > 0 ? 'text-emerald-400' : 'text-zinc-100'}>{formatMoney(play.paid, 'real')}</b></> : play.state === 'running' ? 'still running' : 'not yet played'}
          </>
        ) : (
          'not yet played'
        )}
      </span>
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
