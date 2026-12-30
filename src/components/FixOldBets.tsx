'use client';

// BT-94: "Fix old bets": bets from before the Part of game field whose text has "2h" / "4q" / "more (…)" in it, each
// offered its value. Nothing changes without a click; Set (one bet) and Set all (every bet listed) are one undo step
// each. BT-267: and the bets on a part none of their legs is on. BT-254: over them, the bets saved as Pregame on a part of the game that cannot be, with one button for all. BT-277: and the ones on a game after midnight saved on the next day. BT-322: and everything that says "Timberwolves". Skip hides a bet from the list in this browser (its text only looked alike).
import { useMemo, useState } from 'react';
import { useApp } from './AppProvider';
import { formatDate } from '@/lib/dates';
import { findOldBets, fixPatch, offTheirLegs, PART_LABEL, partTag, readPart } from '@/lib/part';
import type { Bet } from '@/lib/types';
import { lateBets, movedMarks, nightText } from '@/lib/gameNight';
import { wrongPregame } from '@/lib/onlyLive';
import { asBet } from '@/lib/skippedBets';
import { findWolves, toWolves, wolvesCount } from '@/lib/wolves';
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
  const { bets, allBets, plannedBets, skippedBets, writeWolves, update, undoGroup, notify, nba, watched, changeWatched, gameLinks, addGameLink } = useApp();
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState<Set<string>>(() => (typeof window === 'undefined' ? new Set() : readSkipped()));
  const fixes = useMemo(() => findOldBets(bets).filter((f) => !skipped.has(f.bet.id)), [bets, skipped]);
  const pregame = useMemo(() => wrongPregame(bets), [bets]);
  const [openPre, setOpenPre] = useState(false);
  const offLegs = useMemo(() => offTheirLegs(bets), [bets]);
  const [openLegs, setOpenLegs] = useState(false);
  const late = useMemo(() => lateBets(bets, nba.schedule, nba.teams), [bets, nba]);
  const [openLate, setOpenLate] = useState(false);
  const wolves = useMemo(() => findWolves(allBets, plannedBets, skippedBets), [allBets, plannedBets, skippedBets]);
  const [openWolves, setOpenWolves] = useState(false);
  const named = wolvesCount(wolves);
  if (!fixes.length && !pregame.length && !offLegs.length && !late.length && !named) return null;

  const toNights = () => {
    const said = `Moved ${late.length} ${late.length === 1 ? 'bet to its' : 'bets to their'} night`;
    const marks = movedMarks(late, watched, gameLinks);
    void undoGroup(said, undefined, () => {
      if (Object.keys(marks.watched).length) changeWatched(marks.watched, said);
      for (const l of marks.links) void addGameLink(l.game, l.date, l.url);
      return Promise.all(late.map((l) => update(l.bet.id, { gameDate: l.night.day }, {}).catch(() => undefined)));
    }).then(() => notify(said, 'ok', true));
  };

  const patchOf = (f: (typeof fixes)[number]) => {
    const { legs, ...patch } = fixPatch<Bet['legs'][number]>(f);
    return { ...patch, ...(legs ? { legs: legs.map(({ id: _id, ...l }) => (void _id, l)) } : {}) };
  };
  const useLegs = () => {
    const said = `Legs' part used on ${offLegs.length} ${offLegs.length === 1 ? 'bet' : 'bets'}`;
    void undoGroup(said, undefined, () => Promise.all(offLegs.map((f) => update(f.bet.id, { part: f.part, timeLeft: f.timeLeft }, {}).catch(() => undefined)))).then(() => notify(said, 'ok', true));
  };

  const makeLive = () => {
    const said = `Made ${pregame.length} ${pregame.length === 1 ? 'bet' : 'bets'} Live`;
    void undoGroup(said, undefined, () => Promise.all(pregame.map((b) => update(b.id, { situation: 'live' }, {}).catch(() => undefined)))).then(() => notify(said, 'ok', true));
  };
  const text = (b: (typeof fixes)[number]['bet']) => b.betText || b.legs.map((l) => l.selection).filter(Boolean).join(' + ');
  const setOne = (f: (typeof fixes)[number]) => {
    void update(f.bet.id, patchOf(f), { label: `Part of game set: ${text(f.bet)}` })
      .then(() => notify(`Part of game set: ${partTag(f.part, f.timeLeft)}`, 'ok', true))
      .catch(() => undefined);
  };
  const setAll = () => {
    const all = fixes;
    void undoGroup(`Part of game set on ${all.length} bets`, undefined, () => Promise.all(all.map((f) => update(f.bet.id, patchOf(f), {}).catch(() => undefined))))
      .then(() => notify(`Part of game set on ${all.length} bets`, 'ok', true));
  };
  const skip = (id: string) => {
    const next = new Set(skipped).add(id);
    setSkipped(next);
    localStorage.setItem(SKIPPED, JSON.stringify([...next]));
  };

  /** The texts of a bet that change, as they would read. */
  const renamed = (b: Pick<Bet, 'betText' | 'legs' | 'ladder'>) => {
    const texts = [b.betText || b.legs.map((l) => l.selection).filter(Boolean).join(' + '), ...b.legs.map((l) => l.game), ...(b.ladder?.planned ?? []).filter((p) => toWolves(p.selection) !== p.selection).map((p) => `planned: ${p.selection}`)];
    return [...new Set(texts.filter(Boolean).map(toWolves))].join(' · ');
  };
  const wolvesRows = [
    ...wolves.bets.map(({ bet }) => ({ id: bet.id, date: bet.gameDate || bet.placedDate, text: renamed(bet), kind: '' })),
    ...wolves.planned.map(({ now }) => ({ id: now.id, date: now.date, text: [now.selection, now.game].filter(Boolean).join(' · '), kind: 'planned' })),
    ...wolves.skipped.map(({ was }) => ({ id: was.id, date: was.bet.gameDate || was.bet.placedDate, text: renamed(asBet(was)), kind: 'skipped' })),
  ];

  return (
    <div className="mt-4 rounded border border-zinc-800 p-3 text-sm" data-testid="fix-old-bets">
      {named > 0 && (
        <div className={fixes.length || offLegs.length || pregame.length || late.length ? 'mb-3 border-b border-zinc-800 pb-3' : ''} data-testid="fix-wolves">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn text-xs" aria-expanded={openWolves} onClick={() => setOpenWolves((o) => !o)}>
              Fix old bets: Timberwolves ({named})
            </button>
            <span className="text-xs text-zinc-500">The app writes Wolves now; these still say Timberwolves.</span>
            {openWolves && (
              <button type="button" className="btn btn-primary ml-auto text-xs" onClick={writeWolves}>
                Write Wolves in all {named}
              </button>
            )}
          </div>
          {openWolves && (
            <ul className="mt-3 divide-y divide-zinc-800">
              {wolvesRows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-1.5" data-testid="fix-wolves-row">
                  <span className="w-24 shrink-0 text-xs text-zinc-500">{r.date ? formatDate(r.date) : ''}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{r.text}</span>
                  {r.kind && <span className="shrink-0 text-xs text-zinc-500">{r.kind}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {late.length > 0 && (
        <div className={fixes.length || offLegs.length || pregame.length ? 'mb-3 border-b border-zinc-800 pb-3' : ''} data-testid="fix-night">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn text-xs" aria-expanded={openLate} onClick={() => setOpenLate((o) => !o)}>
              Fix old bets: night ({late.length})
            </button>
            <span className="text-xs text-zinc-500">The game started after midnight, and the bet is on the next day.</span>
            {openLate && (
              <button type="button" className="btn btn-primary ml-auto text-xs" onClick={toNights}>
                Move these to their night
              </button>
            )}
          </div>
          {openLate && (
            <ul className="mt-3 divide-y divide-zinc-800">
              {late.map((l) => (
                <li key={l.bet.id} className="flex items-start gap-3 py-1.5" data-testid="fix-night-row">
                  <span className="w-24 shrink-0 text-xs text-zinc-500">{formatDate(l.bet.gameDate)}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text(l.bet)}</span>
                  <span className="shrink-0 text-xs text-zinc-300">{nightText(l.night)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {pregame.length > 0 && (
        <div className={fixes.length || offLegs.length ? 'mb-3 border-b border-zinc-800 pb-3' : ''} data-testid="fix-pregame">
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
      {offLegs.length > 0 && (
        <div className={fixes.length ? 'mb-3 border-b border-zinc-800 pb-3' : ''} data-testid="fix-legs">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn text-xs" aria-expanded={openLegs} onClick={() => setOpenLegs((o) => !o)}>
              Fix old bets: legs ({offLegs.length})
            </button>
            <span className="text-xs text-zinc-500">The bet is on a part of the game that none of its legs is on.</span>
            {openLegs && (
              <button type="button" className="btn btn-primary ml-auto text-xs" onClick={useLegs}>
                Use the legs&apos; part
              </button>
            )}
          </div>
          {openLegs && (
            <ul className="mt-3 divide-y divide-zinc-800">
              {offLegs.map((f) => (
                <li key={f.bet.id} className="flex items-start gap-3 py-1.5" data-testid="fix-legs-row">
                  <span className="w-24 shrink-0 text-xs text-zinc-500">{formatDate(f.bet.placedDate)}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text(f.bet)}</span>
                  <span className="shrink-0 text-xs text-zinc-300">
                    {PART_LABEL[readPart(f.bet.part)]} → {f.mixed ? `Mixed: ${f.mixed}` : PART_LABEL[f.part]}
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
