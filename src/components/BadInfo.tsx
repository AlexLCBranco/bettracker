'use client';

// BT-342: a bet placed on a number that was not true: the question at the save, "Wrong info…" and "Stat changed…" (BT-343) of the menus, Analytics' "Bad
// information", and the switch that counts such bets in the judgment numbers. The rules are src/lib/badInfo.ts.

import { useEffect, useMemo, useRef, useState } from 'react';
import { BAD_LABEL, BAD_TITLE, badInfo, judged, markChanged, markWrong, type BadKind } from '@/lib/badInfo';
import { badReport, behindBad, ENDING_TEXT, type BadFigure } from '@/lib/badReport';
import { questionText } from '@/lib/hadCheck';
import { onPart } from '@/lib/had';
import { samePicks } from '@/lib/spotEdit';
import type { Bet, Leg } from '@/lib/types';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { BetsPopup } from './BetsPopup';
import { OnlyTag } from './OnlySituation';
import { useStoredFlag } from './Period';
import type { MenuItem } from './RowMenu';
import { useSpotItem } from './Spot';
import { useView } from './useView';

const useCountBad = () => useStoredFlag('bettracker:count-bad-info');

/** The bets a judgment number is of: without the ones on bad information, unless he counts them. */
export function useJudged(bets: Bet[]): Bet[] {
  const [count] = useCountBad();
  return useMemo(() => judged(bets, count), [bets, count]);
}

/** "You typed had 33 · box score says 30", before the save. Esc keeps his number. */
export function HadWindow() {
  const { hadAsk: ask } = useApp();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ask) return;
    const back = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      ask.answer(false);
    };
    window.addEventListener('keydown', on, true);
    return () => {
      window.removeEventListener('keydown', on, true);
      back?.focus?.();
    };
  }, [ask]);
  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40">
      <div role="alertdialog" aria-modal="true" aria-label={typeof ask.typed === 'string' ? 'Score coming in' : 'Had coming in'} className="card w-full max-w-md space-y-3 p-5" data-testid="had-check">
        <p className="text-base font-semibold text-zinc-100 [overflow-wrap:anywhere]">{ask.who}</p>
        <p className="text-sm text-zinc-300">{questionText(ask)}</p>
        <p className="text-xs text-zinc-500">Both numbers are kept, and the bet is marked {BAD_LABEL.wrong.toUpperCase()}. “Wrong info…” in its menu takes the mark off.</p>
        <div className="flex flex-wrap gap-2">
          <button ref={first} type="button" className="btn btn-primary" onClick={() => ask.answer(true)}>
            Use {ask.box}
          </button>
          <button type="button" className="btn" onClick={() => ask.answer(false)}>
            Keep {ask.typed}
          </button>
        </div>
      </div>
    </div>
  );
}

/** What a row's menu has for its picks: "Set spot…", "Wrong info…", and on part of a game "Stat changed…". */
export function usePickItems(): (bets: Bet[], legs?: Leg[]) => MenuItem[] {
  const { askWrong } = useApp();
  const spot = useSpotItem();
  return (bets, legs) => [...spot(bets, legs), ...(bets.some((b) => b.legs.length) ? [{ label: `${BAD_LABEL.wrong}…`, icon: '!', onClick: () => askWrong({ bets, legs, kind: 'wrong' }) }] : []), ...(bets.some((b) => b.legs.some((l) => (!legs || legs.some((x) => x.id === l.id)) && onPart(b, l))) ? [{ label: `${BAD_LABEL.changed}…`, icon: '±', onClick: () => askWrong({ bets, legs, kind: 'changed' }) }] : [])];
}

const STARTERS = ['book showed another number', 'wrong line', 'he was ruled out'];

export function WrongWindow() {
  const { wrongAsk } = useApp();
  return wrongAsk && <Asking key={(wrongAsk.legs ?? wrongAsk.bets).map((x) => x.id).join()} bets={wrongAsk.bets} legs={wrongAsk.legs} kind={wrongAsk.kind} />;
}

const count = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : null);

function Asking({ bets, legs, kind }: { bets: Bet[]; legs?: Leg[]; kind: BadKind }) {
  const { askWrong, allBets, update, undoGroup, notify } = useApp();
  const change = kind === 'changed';
  const picks = (legs ?? bets.flatMap((b) => b.legs)).filter((l) => !change || bets.some((b) => b.legs.some((x) => x.id === l.id) && onPart(b, l)));
  const names = [...new Map(picks.map((l) => [`${l.game}|${l.selection}`, l])).values()];
  const [only, setOnly] = useState<string>(names.length === 1 ? names[0]!.id : '');
  const mine = only ? names.filter((l) => l.id === only) : picks;
  const hadOf = (l: Leg) => {
    const b = bets.find((x) => x.legs.some((y) => y.id === l.id));
    return b?.type === 'solo' ? { ...l, had: b.had } : l;
  };
  const is = mine.some((l) => badInfo(hadOf(l)) === kind);
  const first = mine.map(hadOf).find((l) => l.had != null);
  const [was, setWas] = useState<string | null>(null);
  const [now, setNow] = useState('');
  const old = was ?? String((is ? first?.facts?.had?.typed : first?.had) ?? '');
  const [from, to] = [count(old), count(now)];
  const ready = !change || (from != null && to != null && from !== to);
  const [text, setText] = useState(picks.map((l) => l.facts?.wrong).find(Boolean) ?? '');
  const close = () => askWrong(null);
  const put = (off = false) => {
    close();
    const ids = new Set(bets.map((b) => b.id));
    const halves = new Set(bets.flatMap((b) => (b.splitFrom ? [b.splitFrom.id] : [])));
    const on = samePicks(mine);
    const changes = allBets.filter((b) => ids.has(b.id) || (b.splitFrom && halves.has(b.splitFrom.id))).flatMap((b) => {
      const patch = change ? markChanged(b, on, off ? null : { was: from!, now: to! }) : markWrong(b, on, off ? null : text);
      return patch ? [{ id: b.id, patch }] : [];
    });
    if (!changes.length) return;
    const said = off ? `${BAD_LABEL[kind]} taken off` : `Marked ${BAD_LABEL[kind]}`;
    void undoGroup(said, undefined, () => Promise.all(changes.map((c) => update(c.id, c.patch, {}).catch(() => undefined)))).then(() => notify(said));
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={BAD_LABEL[kind]}
        className="card w-full max-w-lg space-y-3 p-5"
        data-testid={change ? 'changed-window' : 'wrong-window'}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          close();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) put();
        }}
      >
        <p className="text-base font-semibold text-zinc-100">{BAD_LABEL[kind]}</p>
        {names.length === 1 ? (
          <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">{names[0]!.selection}</p>
        ) : (
          <select className="field" aria-label="Pick" value={only} onChange={(e) => setOnly(e.target.value)}>
            <option value="">Every pick of it</option>
            {names.map((l) => (
              <option key={l.id} value={l.id}>
                {l.selection || l.game}
              </option>
            ))}
          </select>
        )}
        {change && (
          <div className="flex gap-3 text-xs text-zinc-400">
            <label className="flex-1 space-y-1">
              <span>Had when you bet</span>
              <input className="field" inputMode="numeric" value={old} placeholder="6" onChange={(e) => setWas(e.target.value)} />
            </label>
            <label className="flex-1 space-y-1">
              <span>Corrected to</span>
              <input autoFocus className="field" inputMode="numeric" value={now} placeholder="5" onChange={(e) => setNow(e.target.value)} />
            </label>
          </div>
        )}
        {!change && <input autoFocus className="field" aria-label="What was wrong" maxLength={200} value={text} placeholder="book showed 33" onChange={(e) => setText(e.target.value)} />}
        {!change && !text.trim() && (
          <div className="flex flex-wrap gap-1">
            {STARTERS.map((s) => (
              <button key={s} type="button" className="rounded border border-zinc-700 px-1.5 text-[11px] leading-5 text-zinc-300 hover:border-zinc-500 hover:text-white" onClick={() => setText(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            Mark it
          </button>
          {is && (
            <button type="button" className="btn" onClick={() => put(true)}>
              Take it off
            </button>
          )}
          <button type="button" className="btn ml-auto" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

/** Under a judgment number: how many bets are left out of it. */
export function LeftOut({ bets }: { bets: Bet[] }) {
  const n = bets.length - useJudged(bets).length;
  return n > 0 ? (
    <p className="mt-3 text-xs text-zinc-500" data-testid="bad-left-out">
      {n} {n === 1 ? 'bet' : 'bets'} on bad information left out: the switch is under “{BAD_TITLE}” on the Overview.
    </p>
  ) : null;
}

const KINDS = Object.keys(BAD_LABEL) as BadKind[];

/** `bets`: on the page's scale, as `fmt` is; `money`: the same bets as they are saved. */
export function BadInfoSection({ bets, money, fmt }: { bets: Bet[]; money: Bet[]; fmt(n: number, signed?: boolean): string }) {
  const { names } = useApp();
  const [count, setCount] = useCountBad();
  const [picked, setPicked] = useView<BadFigure | null>('bad-figure', null);
  const behind = useMemo(() => (picked ? behindBad(picked, money, names) : null), [picked, money, names]);
  const idOf = (f: BadFigure) => `bad|${f.kind}|${f.end ?? ''}|${f.book ?? ''}`;
  const button = (f: BadFigure, n: number) => {
    const on = !!picked && idOf(picked) === idOf(f);
    return (
      <button type="button" className="tabular-nums text-zinc-200 underline decoration-zinc-600 underline-offset-2 hover:text-white" title="Show the bets behind it" aria-haspopup="dialog" aria-expanded={on} data-figure={idOf(f)} onClick={() => setPicked(on ? null : f)}>
        {n}
      </button>
    );
  };
  const net = (n: number) => <span className={`tabular-nums ${n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : ''}`}>{fmt(n, true)}</span>;
  return (
    <section className="card space-y-2 px-5 py-3 text-sm text-zinc-400" data-testid="bad-info">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-zinc-100">
          {BAD_TITLE}
          <OnlyTag />
        </h2>
        <label className="ml-auto flex items-center gap-2 text-xs" title="Your record by market, spot, no brainer, player and team, and the swing list. The money always counts." data-no-picture>
          <input type="checkbox" checked={count} onChange={(e) => setCount(e.target.checked)} />
          Count bad-information bets
        </label>
        <CopyPicture what={BAD_TITLE} className="" />
      </div>
      {KINDS.map((kind) => {
        const r = badReport(kind, bets);
        return (
          <div key={kind} data-testid="bad-line" data-kind={kind}>
            <span className="font-semibold text-zinc-200">{BAD_LABEL[kind]}</span>{' '}
            {!r.units.length ? (
              <span className="text-zinc-500">none in this period</span>
            ) : (
              <>
                · {button({ kind }, r.units.length)} {r.units.length === 1 ? 'bet' : 'bets'} {net(r.net)}
                {r.ends.map((e) => (
                  <span key={e.ending} data-testid={`bad-${e.ending}`}>
                    {' '}
                    · {ENDING_TEXT[e.ending]} {button({ kind, end: e.ending }, e.units.length)}
                    {e.ending === 'cashed' && r.woulda.won + r.woulda.lost > 0 && ` (woulda won ${r.woulda.won}, woulda lost ${r.woulda.lost})`}
                  </span>
                ))}
                <div className="flex flex-wrap gap-x-3 text-xs" data-testid="bad-books">
                  {r.books.map((b) => (
                    <span key={b.book}>
                      {b.book} {button({ kind, book: b.book }, b.units.length)} {net(b.net)}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}
      {picked && behind && <BetsPopup key={idOf(picked)} figure={idOf(picked)} of={behind} close={() => setPicked(null)} />}
    </section>
  );
}
