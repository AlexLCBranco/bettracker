'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { rowBets, rowKey, type BetRow } from '@/lib/dutch';
import { LAST, marketRecords, type PastBet, type RecordNet } from '@/lib/marketRecord';
import { formatMoney, formatOdds, MONEY_SYMBOL } from '@/lib/money';
import { MONEY_SCOPE_LABEL } from '@/lib/scope';
import { formatDate, todayISO } from '@/lib/dates';
import { pickName, picksBehind, pickTone, RECENT_DAYS, spotPicks } from '@/lib/spotRecord';
import { spotsNow, warningText } from '@/lib/spotWarning';
import { formatPercent } from '@/lib/stats';
import type { Tone } from '@/lib/tone';
import type { Bet } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { recordBehind, whoHref } from '@/lib/who';
import { BetsPopup } from './BetsPopup';
import { useMoneyScope } from './Money';
import { MONEY_TEXT } from './moneyStyle';
import { useJudged } from './BadInfo';
import { WARNING } from './SpotWarning';
import { betsOfKey, useOpenRow } from './useOpenLadder';
import { useView } from './useView';

const SQUARE: Record<Tone, string> = { win: 'bg-emerald-500', loss: 'bg-red-500', partial: 'bg-amber-400', neutral: 'bg-zinc-500', pending: 'bg-zinc-700', alive: 'bg-blue-500' };
const SAID: Record<Tone, string> = { win: 'won', loss: 'lost', partial: 'half won or half lost', neutral: 'even', pending: 'pending', alive: 'alive' };

/**
 * BT-178: his record on the open bet's markets, and on the player or team it names. `bets`: the ones the money switch shows.
 * `onOpen`: a square was clicked, its row is shown in the rail. BT-275: a click anywhere else on a line lists its bets.
 */
export function MarketRecords({ row, bets: shown, onOpen }: { row: BetRow; bets: Bet[]; onOpen(key: string): void }) {
  const { bets: all, names, nba, sameNames } = useApp();
  const bets = useJudged(shown);
  const [scope] = useMoneyScope();
  const openRow = useOpenRow();
  const lines = useMemo(() => marketRecords(row, bets, all, nba.teams, names, sameNames), [row, bets, all, nba.teams, names, sameNames]);
  // BT-335: how he does on the open bet's spots lately; unlike the lines above, the open bet is in it: it says how he is, as Analytics does
  const today = todayISO();
  const spots = useMemo(() => {
    const legs = rowBets(row).flatMap((b) => b.legs);
    return legs.some((l) => l.spot) ? spotsNow(spotPicks(bets), legs, today, names) : [];
  }, [row, bets, today, names]);
  // kept with the open row: another row's lines have a popup of their own
  const [picked, setPicked] = useView<{ row: string; line: string } | null>('rail-figure', null);
  const on = rowKey(row);
  const pick = picked?.row === on ? lines.find((r) => r.key === picked.line) : undefined;
  const spot = picked?.row === on ? spots.find((s) => s.key === picked.line) : undefined;
  const behind = useMemo(() => (pick ? recordBehind(pick, names) : spot && picksBehind(`${spot.label} · last ${RECENT_DAYS} days · ${count(spot.picks.length)}`, spot.picks, bets, names)), [pick, spot, bets, names]);
  const chosen = pick ?? spot;
  const open = (key: string) => {
    if (chosen) setPicked(null);
    openRow(key, betsOfKey(key, all));
    onOpen(key);
  };
  if (!lines.length && !spots.length) return null;
  return (
    <section className="space-y-2.5 border-t border-zinc-800 pt-3" aria-label="Your record" data-testid="rail-records">
      {spots.map((s) => {
        const some = s.picks.length > 0;
        const toggle = () => setPicked(spot === s ? null : { row: on, line: s.key });
        const tone = s.bad ? 'text-red-400' : '';
        return (
          <div
            key={s.key}
            className={some ? `cursor-pointer rounded hover:bg-zinc-800/60 ${spot === s ? 'bg-zinc-800/60' : ''}` : undefined}
            data-testid="rail-record"
            data-kind="spot"
            data-bad={s.bad || undefined}
            data-figure={some ? `rail|${s.key}` : undefined}
            onClick={some ? (e) => !(e.target as HTMLElement).closest('a, button') && toggle() : undefined}
          >
            <h3 className={`text-xs font-semibold [overflow-wrap:anywhere] ${tone || 'text-zinc-300'}`} title="Every pick with this spot, on any kind of bet, this one too once it is settled">
              {s.label} · last {RECENT_DAYS} days
            </h3>
            {!some ? (
              <p className="text-xs text-zinc-500">No settled pick on this spot</p>
            ) : (
              <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums ${tone || 'text-zinc-400'}`}>
                <button type="button" title="Show the picks behind it" aria-haspopup="dialog" aria-expanded={spot === s} onClick={toggle} data-testid="rail-record-bets">
                  {count(s.picks.length)}
                </button>
                <span className={tone || 'text-zinc-200'} title="Won – lost">
                  {s.record.won}–{s.record.lost}
                </span>
                <span title="Won / (won + lost)">{formatPercent(s.record.winRate)}</span>
                <Squares last={s.picks.slice(0, LAST).map((p) => ({ key: p.row, tone: pickTone(p), name: pickName(p, names), odds: p.leg.odds ?? 0, date: p.date }))} open={open} />
              </div>
            )}
            {s.bad && (
              <p className={`mt-0.5 ${WARNING}`} data-testid="spot-warning">
                {warningText(s.record)}
              </p>
            )}
          </div>
        );
      })}
      {lines.map((r) => {
        const some = r.bets > 0 || r.net.length > 0;
        const toggle = () => setPicked(pick === r ? null : { row: on, line: r.key });
        return (
        <div
          key={r.key}
          className={some ? `cursor-pointer rounded hover:bg-zinc-800/60 ${pick === r ? 'bg-zinc-800/60' : ''}` : undefined}
          data-testid="rail-record"
          data-kind={r.kind}
          data-figure={some ? `rail|${r.key}` : undefined}
          onClick={some ? (e) => !(e.target as HTMLElement).closest('a, button') && toggle() : undefined}
        >
          <h3 className="text-xs font-semibold text-zinc-300 [overflow-wrap:anywhere]" title={r.kind === 'market' ? 'Your other bets with every leg on this market, as Analytics counts them' : 'Your other bets with every leg on this player or team'}>
            {r.who ? (
              <Link href={whoHref(r.who)} className="hover:text-white hover:underline" title="All your bets on this player or team" data-testid="rail-record-who">
                {r.label}
              </Link>
            ) : (
              r.label
            )}
          </h3>
          {!some ? (
            <p className="text-xs text-zinc-500">{r.first ? 'First bet on this market' : `No settled${scope === 'both' ? '' : ` ${MONEY_SCOPE_LABEL[scope]}`} bet on just this market yet`}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-400">
              <button type="button" title="Show the bets behind it" aria-haspopup="dialog" aria-expanded={pick === r} onClick={toggle} data-testid="rail-record-bets">
                {r.bets} {r.bets === 1 ? 'bet' : 'bets'}
              </button>
              <span className="text-zinc-200" title="Won – lost">
                {r.wins}–{r.losses}
              </span>
              <span title="Won / (won + lost)">{formatPercent(r.winRate)}</span>
              {r.net.map((n) => (
                <Net key={n.money} n={n} named={r.net.length > 1 || n.money !== 'real'} />
              ))}
              <Squares last={r.last} open={open} />
            </div>
          )}
        </div>
        );
      })}
      {chosen && behind && <BetsPopup key={chosen.key} figure={`rail|${chosen.key}`} of={behind} close={() => setPicked(null)} onOpen={open} />}
    </section>
  );
}

const count = (n: number) => `${n} ${n === 1 ? 'pick' : 'picks'}`;

function Net({ n, named }: { n: RecordNet; named: boolean }) {
  const money = formatMoney(n.profit, n.paid, true);
  return (
    <span className={`font-semibold ${n.profit > 0 ? 'text-emerald-400' : n.profit < 0 ? 'text-red-400' : 'text-zinc-400'}`} title={`Net: ${money}`} data-testid="rail-record-net">
      {named && n.units != null && <span className={`mr-1 text-[10px] font-normal ${MONEY_TEXT[n.money] || 'text-zinc-500'}`}>{MONEY_SYMBOL[n.money]}</span>}
      {n.units != null ? formatUnits(n.units, true) : money}
    </span>
  );
}

function Squares({ last, open }: { last: PastBet[]; open(key: string): void }) {
  return (
    <span className="ml-auto flex gap-1">
      {last.map((b, i) => {
        const said = `${b.name} · ${b.odds ? `${formatOdds(b.odds, 2)} · ` : ''}${SAID[b.tone]} · ${formatDate(b.date)}`;
        return <button key={`${b.key}|${i}`} type="button" className={`h-3 w-3 rounded-sm hover:ring-2 hover:ring-zinc-300 ${SQUARE[b.tone]}`} title={`${said}. Click to open it`} aria-label={said} onClick={() => open(b.key)} data-testid="rail-record-bet" data-tone={b.tone} data-row={b.key} />;
      })}
    </span>
  );
}
