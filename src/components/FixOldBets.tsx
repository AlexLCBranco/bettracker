'use client';

// BT-94: "Fix old bets": bets from before the Part of game field whose text has "2h" / "4q" / "more (…)" in it, each
// offered its value. Nothing changes without a click; Set (one bet) and Set all (every bet listed) are one undo step
// each. BT-254: over them, the bets saved as Pregame on a part of the game that cannot be, with one button for all. Skip hides a bet from the list in this browser (its text only looked alike).
import { useMemo, useState } from 'react';
import { useApp } from './AppProvider';
import { formatDate } from '@/lib/dates';
import { findOldBets, partTag } from '@/lib/part';
import { wrongPregame } from '@/lib/onlyLive';
import { PartTag } from './PartChips';

const SKIPPED = 'bettracker.partFix.skipped';

function readSkipped(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(SKIPPED) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function FixOldBets() {
  const { bets, update, undoGroup, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState<Set<string>>(() => (typeof window === 'undefined' ? new Set() : readSkipped()));
  const fixes = useMemo(() => findOldBets(bets).filter((f) => !skipped.has(f.bet.id)), [bets, skipped]);
  const pregame = useMemo(() => wrongPregame(bets), [bets]);
  const [openPre, setOpenPre] = useState(false);
  if (!fixes.length && !pregame.length) return null;

  const makeLive = () => {
    const said = `Made ${pregame.length} ${pregame.length === 1 ? 'bet' : 'bets'} Live`;
    void undoGroup(said, undefined, () => Promise.all(pregame.map((b) => update(b.id, { situation: 'live' }, {}).catch(() => undefined)))).then(() => notify(said, 'ok', true));
  };
  const text = (b: (typeof fixes)[number]['bet']) => b.betText || b.legs.map((l) => l.selection).filter(Boolean).join(' + ');
  const setOne = (f: (typeof fixes)[number]) => {
    void update(f.bet.id, { part: f.part, timeLeft: f.timeLeft }, { label: `Part of game set: ${text(f.bet)}` })
      .then(() => notify(`Part of game set: ${partTag(f.part, f.timeLeft)}`, 'ok', true))
      .catch(() => undefined);
  };
  const setAll = () => {
    const all = fixes;
    void undoGroup(`Part of game set on ${all.length} bets`, undefined, () => Promise.all(all.map((f) => update(f.bet.id, { part: f.part, timeLeft: f.timeLeft }, {}).catch(() => undefined))))
      .then(() => notify(`Part of game set on ${all.length} bets`, 'ok', true));
  };
  const skip = (id: string) => {
    const next = new Set(skipped).add(id);
    setSkipped(next);
    localStorage.setItem(SKIPPED, JSON.stringify([...next]));
  };

  return (
    <div className="mt-4 rounded border border-zinc-800 p-3 text-sm" data-testid="fix-old-bets">
      {pregame.length > 0 && (
        <div className={fixes.length ? 'mb-3 border-b border-zinc-800 pb-3' : ''} data-testid="fix-pregame">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn text-xs" aria-expanded={openPre} onClick={() => setOpenPre((o) => !o)}>
              Fix old bets: Pregame ({pregame.length})
            </button>
            <span className="text-xs text-zinc-500">Saved as Pregame, on a part of the game that is placed during the game.</span>
            {openPre && (
              <button type="button" className="btn btn-primary ml-auto text-xs" onClick={makeLive}>
                Make these Live
              </button>
            )}
          </div>
          {openPre && (
            <ul className="mt-3 divide-y divide-zinc-800">
              {pregame.map((b) => (
                <li key={b.id} className="flex items-start gap-3 py-1.5" data-testid="fix-pregame-row">
                  <span className="w-24 shrink-0 text-xs text-zinc-500">{formatDate(b.placedDate)}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text(b)}</span>
                  <span className="shrink-0 text-xs">
                    {[...new Set([partTag(b.part, b.timeLeft), ...b.legs.map((l) => partTag(l.part, l.timeLeft))])].map((t) => t && <PartTag key={t} text={t} />)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {fixes.length > 0 && (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn text-xs" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Fix old bets ({fixes.length})
        </button>
        <span className="text-xs text-zinc-500">Bets from before Part of game whose text says 2h, 4q or more (…).</span>
        {open && (
          <button type="button" className="btn btn-primary ml-auto text-xs" onClick={setAll}>
            Set all {fixes.length}
          </button>
        )}
      </div>
      )}
      {open && fixes.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800">
          {fixes.map((f) => (
            <li key={f.bet.id} className="flex items-center gap-3 py-1.5" data-testid="fix-row">
              <span className="w-24 shrink-0 text-xs text-zinc-500">{formatDate(f.bet.placedDate)}</span>
              <span className="min-w-0 flex-1 truncate" title={text(f.bet)}>
                {text(f.bet)}
              </span>
              <span className="shrink-0 text-xs">
                <PartTag text={partTag(f.part, f.timeLeft) ?? ''} />
              </span>
              <button type="button" className="btn shrink-0 text-xs" onClick={() => setOne(f)} aria-label={`Set ${partTag(f.part, f.timeLeft)}: ${text(f.bet)}`}>
                Set
              </button>
              <button type="button" className="shrink-0 text-xs text-zinc-500 hover:text-white" onClick={() => skip(f.bet.id)} aria-label={`Skip: ${text(f.bet)}`}>
                Skip
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
