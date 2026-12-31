'use client';

// BT-312: "For mission…" in the bet window, and BT-352 in the dutch window: which mission the bet is made for.

import type { Mission } from '@/lib/missions';

export function ForMission({ offered, mission, onPick }: { offered: Mission[]; mission: Mission | undefined; onPick(id: string): void }) {
  if (!offered.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="for-mission">
      <label className="flex min-w-0 items-center gap-2 text-zinc-300">
        For mission…
        <select className="field w-80 py-0.5 text-xs" value={mission?.id ?? ''} onChange={(e) => onPick(e.target.value)} aria-label="For mission">
          <option value="">None</option>
          {offered.map((m) => (
            <option key={m.id} value={m.id}>
              {`${m.book} · ${m.task}`}
            </option>
          ))}
        </select>
      </label>
      {mission?.counts === 'hypothetical' && (
        <span className="text-xs text-amber-200" data-testid="for-mission-apart">
          Kept on the mission&apos;s card: not in the bet log or any total
        </span>
      )}
    </div>
  );
}
