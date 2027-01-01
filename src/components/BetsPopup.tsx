'use client';

// BT-214: the bets behind a number: a popup under what was clicked, each line leading to the bet, its day and its games.
// Which bets, and what they add up to, is worked out where the number is (src/lib/who.ts, `behind`).

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { gameMarks } from '@/lib/boxScore';
import { formatDate } from '@/lib/dates';
import { betGames, rowOfKey } from '@/lib/dayRail';
import { linksForBets } from '@/lib/gameLinks';
import { groupHref } from '@/lib/groupFilter';
import { formatOdds } from '@/lib/money';
import { formatPercent } from '@/lib/stats';
import { rowDate } from '@/lib/table';
import { views } from '@/lib/viewHistory';
import type { Behind, BehindLine } from '@/lib/who';
import { Amounts, netAmounts, ResultSquare, settledNet } from './Amounts';
import { useApp } from './AppProvider';
import { barBottom } from './narrow';
import { NumberSwitch, type Numbering } from './Headline';
import { GameLinkMarks } from './GameLinkMarks';
import { useFindMatch } from './useMySlate';
import { betsOfKey, useOpenRow } from './useOpenLadder';

const GAP = 6;
const WIDTH = 860;

/** What was clicked carries `data-figure`, so the popup finds it again after a step back to the page. */
const triggerOf = (figure: string) => [...document.querySelectorAll<HTMLElement>('[data-figure]')].find((x) => x.dataset.figure === figure) ?? null;

/** Under what was clicked, or over it where there is more room; it scrolls with the page. */
function place(box: HTMLElement, figure: string) {
  const at = triggerOf(figure)?.getBoundingClientRect();
  if (!at) return;
  // the body: the page keeps a strip free for the scroll bar
  const vw = document.body.clientWidth;
  // the top bar stays over the popup: one line high, or two (BT-351)
  const bar = barBottom() + 7;
  box.style.width = `${Math.min(WIDTH, vw - 16)}px`;
  box.style.maxHeight = '';
  const under = window.innerHeight - at.bottom - GAP - 8;
  const over = at.top - bar - GAP;
  const below = under >= Math.min(box.scrollHeight, 360) || under >= over;
  box.style.maxHeight = `${Math.max(220, below ? under : over)}px`;
  box.style.left = `${Math.max(8, Math.min(at.left, vw - box.offsetWidth - 8)) + window.scrollX}px`;
  box.style.top = `${window.scrollY + (below ? at.bottom + GAP : at.top - GAP - box.offsetHeight)}px`;
}

/** `numbering`: the switch that puts each line's number of the record on it (BT-284). `onOpen`: a line was clicked, on the Bets page itself (BT-275); anywhere else the line opens that page. */
export function BetsPopup({ figure, of, roi, numbering, close, onOpen }: { figure: string; of: Behind; roi?: boolean; numbering?: Numbering; close(): void; onOpen?(key: string): void }) {
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  useEffect(() => {
    closing.current = close;
  });
  useLayoutEffect(() => {
    const put = () => box.current && place(box.current, figure);
    put();
    // the page above it can still grow after it opens (a chart, the bets of a section)
    const watch = new ResizeObserver(put);
    watch.observe(document.body);
    window.addEventListener('resize', put);
    // what is in the day rail stays or scrolls by itself while the page scrolls
    const scrolled = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && triggerOf(figure)?.closest('.rail')) put();
    };
    document.addEventListener('scroll', scrolled, true);
    return () => {
      document.removeEventListener('scroll', scrolled, true);
      watch.disconnect();
      window.removeEventListener('resize', put);
    };
  }, [figure, of]);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    // on the click and before anything else hears it: closing and whatever the click does are one step of ← →
    const away = (e: MouseEvent) => {
      const t = e.target as Element;
      // another number opens its own; the arrows walk the steps themselves; a window over the page is not the page
      if (!box.current?.contains(t) && !t.closest('[data-figure], [data-testid=page-back], [data-testid=page-forward], [aria-modal=true]')) closing.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[aria-modal=true]')) return;
      e.stopPropagation();
      closing.current();
      const t = triggerOf(figure);
      // a line of a table is opened by the button in it
      (t?.querySelector('button') ?? t)?.focus({ preventScroll: true });
    };
    document.addEventListener('click', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('click', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [figure]);
  const head = 'sticky top-0 bg-zinc-900 px-2 py-1.5 font-medium';
  const foot = 'sticky bottom-0 border-t border-zinc-700 bg-zinc-900 px-2 py-2 text-right align-top font-semibold tabular-nums';
  return createPortal(
    // under the top bar (z-30), over the page
    <div ref={box} role="dialog" aria-label={of.title} tabIndex={-1} className="absolute z-20 flex flex-col rounded-md border border-zinc-600 bg-zinc-900 text-sm shadow-2xl outline-none" data-testid="bets-popup">
      <div className="flex items-start gap-3 px-3 pb-1 pt-2.5">
        <h3 className="min-w-0 flex-1 font-semibold text-zinc-100 [overflow-wrap:anywhere]" data-testid="bets-popup-title">
          {of.title}
        </h3>
        {numbering && of.lines.length > 0 && <NumberSwitch {...numbering} className="pt-0.5" />}
        <button type="button" className="rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Close (Esc)" aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
      {!of.lines.length ? (
        <p className="px-3 pb-3 text-zinc-500">No bets behind this number.</p>
      ) : (
        <div className="min-h-0 overflow-y-auto px-1 pb-1">
          <table className="w-full" aria-label="Bets">
            <thead>
              <tr className="text-left text-xs text-zinc-400">
                <th className={head}>
                  <span className="sr-only">Result</span>
                </th>
                <th className={head}>Date</th>
                <th className={head}>Bet</th>
                <th className={`${head} text-right`}>Odds</th>
                <th className={`${head} text-right`}>Stake</th>
                <th className={`${head} text-right`}>Net</th>
              </tr>
            </thead>
            <tbody>
              {of.lines.map((l) => (
                <PopupLine key={l.id ?? l.key} l={l} numbered={!!numbering?.on} close={close} onOpen={onOpen} />
              ))}
            </tbody>
            <tfoot data-testid="bets-popup-total">
              <tr>
                <td className={foot} />
                <td className={`${foot} !text-left`}>Total</td>
                <td className={`${foot} !text-left`}>
                  {of.all.wins + of.all.losses > 0 && (
                    <>
                      {of.all.wins}–{of.all.losses} <span className="ml-1.5 font-normal text-zinc-400">{formatPercent(of.all.winRate)}</span>
                    </>
                  )}
                </td>
                <td className={foot}>
                  {of.odds != null && <span className="block whitespace-nowrap" data-testid="bets-popup-odds">avg {formatOdds(of.odds, 2)}</span>}
                  {roi && of.all.money.map((m) => m.roi != null && <span key={m.money} className="block whitespace-nowrap">ROI {formatPercent(m.roi, true)}</span>)}
                </td>
                <td className={foot} data-testid="bets-popup-stake">
                  <Stakes of={of.stake} />
                </td>
                <td className={foot} data-testid="bets-popup-net">
                  <Amounts of={settledNet(of.all)} small />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>,
    document.body,
  );
}

const Stakes = ({ of }: { of: Behind['stake'] }) => <Amounts of={of.map((s) => ({ ...s, paid: s.money }))} small />;

function PopupLine({ l, numbered, close, onOpen }: { l: BehindLine; numbered: boolean; close(): void; onOpen?(key: string): void }) {
  const { bets: all, names, gameLinks, nba, pickMark } = useApp();
  const openRow = useOpenRow();
  const router = useRouter();
  const here = usePathname() === '/';
  const openDay = (href: string) => {
    if (!here) return router.push(href);
    close();
    views.go(href);
  };
  // the day the Bets page has it under (a dutch on its first day)
  const day = useMemo(() => {
    const row = rowOfKey(l.key, all);
    return row ? rowDate(row) : l.date;
  }, [l, all]);
  // each bet's own day finds its game: a rollover's legs are on several
  const bets = useMemo(() => {
    const [ids, chains] = [new Set(l.ids), new Set(l.chains)];
    const mine = all.filter((b) => ids.has(b.id) || (!!b.rolloverId && chains.has(b.rolloverId)));
    // BT-334: a line that is one pick has that pick's game only
    return l.leg ? mine.map((b) => ({ ...b, legs: b.legs.filter((x) => x.id === l.leg) })) : mine;
  }, [l, all]);
  const findMatch = useFindMatch(bets);
  const { games, pasted } = useMemo(() => {
    const marks = gameMarks(linksForBets(gameLinks, bets), bets, nba.schedule, nba.teams, findMatch, pickMark);
    return { games: betGames(bets, nba.schedule, nba.teams, names).map((g) => ({ ...g, marks: marks.filter((m) => m.game === g.key) })), pasted: marks.filter((m) => !m.game) };
  }, [bets, gameLinks, nba, names, findMatch, pickMark]);
  const cell = 'px-2 py-1.5 text-right align-top tabular-nums';
  return (
    <tr className="border-t border-zinc-800 hover:bg-zinc-800/50" data-testid="bets-popup-line" data-row={l.key}>
      <td className="px-2 py-1.5 align-top">
        <ResultSquare tone={l.tone} />
      </td>
      <td className="px-2 py-1.5 align-top">
        <button type="button" className="whitespace-nowrap tabular-nums text-zinc-400 hover:text-white hover:underline" title="Open this day on the Bets page" onClick={() => openDay(groupHref([{ kind: 'day', key: day }]))} data-testid="bets-popup-day">
          {formatDate(l.leg ? l.date : day)}
        </button>
      </td>
      <td className="w-full px-2 py-1.5 [overflow-wrap:anywhere]">
        {numbered && (
          <span className="mr-1.5 text-xs font-semibold tabular-nums text-amber-300" data-testid="record-number">
            #{l.n}
          </span>
        )}
        <button type="button" className="text-left text-zinc-100 hover:underline" title="Open it on the Bets page" onClick={() => (onOpen ? onOpen(l.key) : openRow(l.key, betsOfKey(l.key, all)))} data-testid="bets-popup-bet">
          {l.name}
        </button>
        {l.note && <span className="ml-2 text-xs text-zinc-500" data-testid="bets-popup-note">{l.note}</span>}
        {(games.length > 0 || pasted.length > 0) && (
          <div className="flex flex-wrap gap-x-3 text-xs text-zinc-500">
            {games.map((g) => (
              <span key={g.key}>
                {g.name}
                {g.marks.length > 0 && <GameLinkMarks links={g.marks} />}
              </span>
            ))}
            {pasted.length > 0 && <GameLinkMarks links={pasted} />}
          </div>
        )}
      </td>
      <td className={`${cell} text-zinc-400`}>{l.odds ? formatOdds(l.odds, 2) : '-'}</td>
      <td className={cell}>
        <Stakes of={l.stake} />
      </td>
      <td className={cell}>{l.net.length ? <Amounts of={netAmounts(l.net)} small /> : l.part && l.tone !== 'pending' ? <span className="text-zinc-500" title="The pick was one part of this bet: no money of its own">-</span> : <span className="text-zinc-500">pending</span>}</td>
    </tr>
  );
}
