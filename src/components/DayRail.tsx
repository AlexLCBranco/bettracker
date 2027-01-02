'use client';

// BT-169: the rail in the empty strip at the right of the bets table, on a window wide enough for it. It shows a day, the
// app's own unless another is picked (BT-292): at stake, the games, the day's planned picks and its note; or the bet clicked in the table with its Pre and Post
// notes to read and write. It asks the server for nothing: everything is already on the page.

import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gameMarks } from '@/lib/boxScore';
import { rowCard } from '@/lib/cards';
import { clubLines } from '@/lib/clubWindows';
import { formatDate, formatDayHeader, formatGameDay, parseDateInput, todayISO } from '@/lib/dates';
import { footballDayUrl, liveDayUrl, nbaSlateUrl, nightlyUrl } from '@/lib/dayLinks';
import { betGames, betsOfDay, dayMoney, railGames, railLines, rowOfKey, shownGames, startTime, toWin, whenText, type MoneyAmounts } from '@/lib/dayRail';
import { notesOf, SLOT_FIELD, SLOT_LABEL, type Texts } from '@/lib/descriptions';
import { betLabel, rowBets, type BetRow } from '@/lib/dutch';
import { distinctLegs } from '@/lib/actuals';
import { allWinText, dutchIfs } from '@/lib/dutchIfs';
import { boxCheck, ownLeg } from '@/lib/extras';
import { dutchLabel, dutchTexts, groupLink, rolloverLabel } from '@/lib/dutchNotes';
import { linksForBets } from '@/lib/gameLinks';
import { onTheirNights } from '@/lib/gameNight';
import { betOn, meetingsOf } from '@/lib/meetings';
import { formatMoney, ownProfit, profitMoney } from '@/lib/money';
import { groupTags } from '@/lib/occasion';
import { pickForm } from '@/lib/planForm';
import { notPlaced } from '@/lib/plannedBets';
import { finalScores, matchOfGame, pastedOn, type RailScore } from '@/lib/railScore';
import { chainSummary } from '@/lib/rollover';
import { shotLine } from '@/lib/shotRow';
import { isFootball, tidyText } from '@/lib/tidy';
import type { Bet, Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { whyText } from '@/lib/labelReasons';
import { LabelChip } from './Annotator';
import { twinRow } from '@/lib/twice';
import { TwiceChip } from './SplitShot';
import { useApp } from './AppProvider';
import { CancelledStories } from './CancelledLadders';
import { AllWinOdds, ProfitText } from './BetTable';
import { GameLinkMarks } from './GameLinkMarks';
import { MarketRecords } from './MarketRecord';
import { RAIL, useRailTop } from './railRoom';
import { DayStakes } from './DayStakes';
import { GameBets, MeetingBets } from './GameBets';
import { intoList, MarkContext, MarkPopups, type ListKind } from './MarkPopups';
import { ClubSquares, FinalScore, RailTeams, RailTime } from './RailTeams';
import { WatchButtons } from './Watched';
import { watchGames, watchKey } from '@/lib/watched';
import { ConfidenceMark } from './Confidence';
import { DateField } from './DateField';
import { DayNoteBlock } from './DayNote';
import { PlannedOdds } from './LadderPlan';
import { Odds } from './OddsTips';
import { AngleLines } from './AngleLines';
import { BoxCheckMark, Extras } from './Extras';
import { minutesText } from '@/lib/minutes';
import { BigDayChip } from './BigDay';
import { useUnitsView } from './Money';
import { useHiddenSports } from './useHiddenSports';
import { useFindMatch, useMySlate } from './useMySlate';
import { useView } from './useView';
import { MONEY_OPTION_LABEL, MONEY_TEXT } from './moneyStyle';
import { AgainChip } from './GoingBack';
import { NoBrainerMarks } from './NoBrainer';
import { OccasionChips } from './Occasion';
import { SITUATION_TEXT } from './situationStyle';
import { TONE_BADGE } from './tone';

const H = 'text-[11px] font-semibold uppercase tracking-wide text-zinc-400';

/** What a click on is not a click on empty space. */
const NOT_EMPTY = 'tr:not([aria-hidden]), header, a, button, input, textarea, select, label, [role=dialog], [role=menu], [data-testid=day-rail]';

type GamePick = { key: string; game: string };

/** `bets`: the ones the money switch shows. `open`: the row clicked in the table, by its key. */
export function DayRail({ bets, open, onClose, onOpen, game, onGame }: { bets: Bet[]; open: string | null; onClose(): void; onOpen(key: string): void; game: string | null; onGame(g: GamePick | null): void }) {
  const { bets: all } = useApp();
  const row = useMemo(() => rowOfKey(open, all), [open, all]);
  // BT-292: the day picked in the panel; null: today, so one left open overnight goes on to the new day
  const [picked, setPicked] = useView<string | null>('rail-date', null);
  const today = todayISO();
  const date = picked ?? today;
  const box = useRailTop(open ?? picked);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const showing = !!row;
  // a click on empty space goes back to the day; caught before React, so what was clicked is still on the page
  useEffect(() => {
    if (!showing) return;
    const away = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(NOT_EMPTY)) close.current();
    };
    document.addEventListener('click', away, true);
    return () => document.removeEventListener('click', away, true);
  }, [showing]);
  return (
    <aside ref={box} className={`card ${RAIL} p-4 text-sm`} aria-label={row ? 'Bet' : date === today ? 'Today' : formatDayHeader(date)} data-testid="day-rail">
      {row ? <BetDetail key={open} row={row} bets={bets} onClose={onClose} onOpen={onOpen} /> : (
        <MarkPopups list={(kind, of) => (kind === 'bets' ? <GameBets bets={bets} date={date} game={of} onOpen={onOpen} /> : kind === 'meetings' ? <MeetingBets game={of} onOpen={onOpen} /> : <DayStakes bets={bets} date={date} money={of as Money} kind={kind} onOpen={onOpen} />)}>
          <Day bets={bets} date={date} onDate={(d) => setPicked(d === today ? null : d)} game={game} onGame={onGame} />
        </MarkPopups>
      )}
    </aside>
  );
}

function Day({ bets: saved, date, onDate, game, onGame }: { bets: Bet[]; date: string; onDate(d: string): void; game: string | null; onGame(g: GamePick | null): void }) {
  const { bets: all, nba, names, plannedBets, dayNotes, gameLinks, openNew } = useApp();
  const popups = useContext(MarkContext);
  const today = todayISO();
  const now = date === today;
  const its = now ? "today's" : "this day's";
  // BT-277: one saved a day late is on its game's night here
  const bets = useMemo(() => onTheirNights(saved, nba.schedule, nba.teams), [saved, nba]);
  const betDays = useMemo(() => new Set(bets.map((b) => b.gameDate || b.placedDate)), [bets]);
  const money = useMemo(() => dayMoney(betsOfDay(bets, date)), [bets, date]);
  const onDay = useMemo(() => bets.filter((b) => (b.gameDate || b.placedDate) === date), [bets, date]);
  const slate = useMySlate(date, onDay.some((b) => b.legs.some((l) => isFootball(l.sport))));
  const findMatch = useFindMatch(onDay);
  const [hidden, flip] = useHiddenSports();
  const every = useMemo(() => railGames(date, bets, nba.schedule, nba.teams, names, slate.matches), [date, bets, nba, names, slate.matches]);
  const { games, chips } = useMemo(() => shownGames(every, hidden), [every, hidden]);
  // BT-345: final scores, on a day that is over only
  const scores = useMemo(() => (date < today ? finalScores(every, date, { bets: onDay, schedule: nba.schedule, snapshot: slate.snapshot, find: findMatch, links: gameLinks }) : new Map<string, RailScore>()), [date, today, every, onDay, nba, slate.snapshot, findMatch, gameLinks]);
  // BT-347: what footykit has of each football match's clubs
  const clubs = useMemo(() => {
    const s = slate.snapshot;
    return new Map(every.flatMap((g) => {
      const m = matchOfGame(g, date, s, findMatch);
      const lines = m && clubLines(g.name, m, s!, pastedOn('sofascore', g, { bets: onDay, links: gameLinks }));
      return lines ? [[g.key, lines] as const] : [];
    }));
  }, [every, date, slate.snapshot, findMatch, onDay, gameLinks]);
  // BT-326: of any kind of money, whatever the money switch shows
  const meetings = useMemo(() => {
    const found = every.flatMap((g) => {
      const m = g.nba && meetingsOf(nba.schedule, g.nba.id);
      return m ? [[g.key, m] as const] : [];
    });
    const bet = betOn(found.flatMap(([, m]) => m.earlier), onTheirNights(all, nba.schedule, nba.teams));
    return new Map(found.map(([key, m]) => [key, { n: m.n, of: m.of, bet: m.earlier.some((x) => bet.has(x.key)) }]));
  }, [every, all, nba]);
  const nightly = nightlyUrl(date);
  const planned = plannedBets.filter((p) => p.date === date).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <div className="space-y-5" data-testid="rail-day">
      <section data-testid="rail-money">
        {/* BT-317: the buttons are last and never move, so an arrow can be clicked again and again */}
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-base font-semibold text-white" data-testid="rail-title">
            {now ? `Tonight · ${formatGameDay(date)}` : formatGameDay(date)}
          </h2>
          <DateField calendar={betDays} className="shrink-0" value={formatDate(date)} onChange={(v) => onDate(parseDateInput(v)!)} aria-label="Day shown" />
        </div>
        <div className="mt-1 flex empty:hidden">
          <BigDayChip date={date} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" data-testid="rail-links">
          <DayButton href={nbaSlateUrl(date)} title={`${now ? "Today's" : "This day's"} games on calendarkit's NBA Slate`} testId="rail-slate">
            NBA Slate
          </DayButton>
          <DayButton href={footballDayUrl(date)} title={`${now ? "Today's" : "This day's"} football games on footykit`} testId="rail-football">
            Football Slate
          </DayButton>
          {/* BT-210: it has no address for another day */}
          {nightly && (
            <DayButton href={nightly} title="NBA Nightly: tonight's games" testId="rail-nightly">
              Nightly
            </DayButton>
          )}
          {/* BT-379: the panel's day is the NBA's date of its games */}
          {nba.schedule.games.some(([, d]) => d === date) && (
            <DayButton href={liveDayUrl(date)} title={`${now ? "Today's" : "This day's"} NBA games live on databallr`} testId="rail-databallr">
              databallr
            </DayButton>
          )}
        </div>
        {money.length === 0 && <p className="mt-1 text-xs text-zinc-500">No bets on {its} games.</p>}
        {money.map((m) => {
          const amount = (k: keyof MoneyAmounts, signed = false) => (
            <>
              {m.units && <span>{formatUnits(m.units[k], signed)}</span>}
              <span className={m.units ? 'ml-1.5 text-[11px] font-normal text-zinc-500' : ''}>{formatMoney(m[k], k === 'stake' ? m.money : profitMoney(m.money), signed)}</span>
            </>
          );
          return (
            <dl key={m.money} className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5" data-testid="rail-money-line" data-money={m.money}>
              {(money.length > 1 || m.money !== 'real') && <dt className={`col-span-2 text-xs ${MONEY_TEXT[m.money] || 'text-zinc-300'}`}>{MONEY_OPTION_LABEL[m.money]}</dt>}
              {m.pending && (
                <>
                  <Line label="At stake" list={{ kind: 'stake', money: m.money }} testId="rail-stake">
                    <span className={MONEY_TEXT[m.money] || 'text-zinc-100'}>{amount('stake')}</span>
                  </Line>
                  <Line label="If all win" list={{ kind: 'all-win', money: m.money }} testId="rail-all-win">
                    <span className="text-emerald-400">{amount('ifAllWin', true)}</span>
                  </Line>
                </>
              )}
              {m.settled && (
                <Line label="So far" title={`What ${its} settled bets made`} testId="rail-so-far">
                  <span className={m.soFar > 0 ? 'text-emerald-400' : m.soFar < 0 ? 'text-red-400' : 'text-zinc-300'}>{amount('soFar', true)}</span>
                </Line>
              )}
            </dl>
          );
        })}
      </section>

      <section data-testid="rail-games">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className={H}>Games</h2>
          {chips.map((c) => (
            <button
              key={c.sport}
              type="button"
              className={`rounded-full border px-2 text-[11px] leading-5 ${c.on ? 'border-zinc-600 text-zinc-200 hover:border-zinc-400' : 'border-dashed border-zinc-700 text-zinc-500 hover:text-zinc-300'}`}
              aria-pressed={c.on}
              title={c.on ? `${c.sport} games are shown. Click to hide the ones with no bet.` : `${c.sport} games with no bet are hidden. Click to show them.`}
              onClick={() => flip(c.sport)}
              data-testid="rail-sport"
              data-sport={c.sport}
            >
              <span className={`mr-1 font-bold ${c.on ? 'text-emerald-400' : 'text-red-400'}`} aria-hidden data-testid="rail-sport-mark">
                {c.on ? '✓' : '✕'}
              </span>
              {c.sport}
              {!c.on && ` · ${c.hidden} hidden`}
            </button>
          ))}
        </div>
        {every.length === 0 && <p className="mt-1 text-xs text-zinc-500">{now ? 'No games today.' : 'No games on this day.'}</p>}
        {/* BT-369: the column of the "2 bets" chip (--bets), its own: on a narrow panel the number alone */}
        <ul className="@container/games -mx-1.5 mt-1">
          {games.map((g) => {
            const on = game === g.key;
            const lines = railLines(g);
            const score = scores.get(g.key);
            const two = clubs.get(g.key);
            return (
              <li key={g.key} className="flex items-center">
                <div className="relative flex min-w-0 flex-1 [--bets:28px] @min-[340px]/games:[--bets:60px]">
                  <button
                    type="button"
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded px-1.5 py-1 text-left ${on ? 'bg-sky-500/25 text-sky-100' : 'hover:bg-zinc-800'}`}
                    aria-pressed={on}
                    title={on ? 'Show every bet again' : `Show only the bets on ${g.name}`}
                    onClick={() => onGame(on ? null : { key: g.key, game: g.name })}
                    // BT-272: the keyboard's way to the chip's pop-up, and with ↓ into it
                    onFocus={(e) => {
                      const chip = e.currentTarget.querySelector<HTMLElement>('[data-testid=rail-game-bets]');
                      if (chip && e.currentTarget.matches(':focus-visible')) popups?.show(chip, { game: g.key, team: '', kind: 'bets' }, true);
                    }}
                    onBlur={() => popups?.leave()}
                    onKeyDown={intoList}
                    data-testid="rail-game"
                    data-game={g.key}
                  >
                    <RailTime g={g} teams={lines.length > 0} meeting={meetings.get(g.key)} />
                    <RailTeams lines={lines} name={g.name} clubs={two} className={g.bets ? 'text-zinc-100' : 'text-zinc-400'} />
                    {/* BT-345: the score's column (its link lies over it: a link cannot be in a button), then the bets'; both kept on every line */}
                    <span className="-ml-1 flex w-[calc(var(--bets)+28px)] shrink-0 justify-end">
                      {g.bets > 0 && (
                        <span className="relative shrink-0 whitespace-nowrap rounded-full bg-emerald-500/20 px-1.5 text-xs font-semibold text-emerald-200" title="" data-mark="" onMouseEnter={(e) => popups?.show(e.currentTarget, { game: g.key, team: '', kind: 'bets' })} onMouseLeave={() => popups?.leave()} data-testid="rail-game-bets">
                          {g.bets}
                          <span className="hidden @min-[340px]/games:inline"> {g.bets === 1 ? 'bet' : 'bets'}</span>
                          <i className="absolute inset-0 @min-[340px]/games:hidden" title={`${g.bets} ${g.bets === 1 ? 'bet' : 'bets'}`} />
                        </span>
                      )}
                    </span>
                  </button>
                  {two && <ClubSquares clubs={two} />}
                  {score && <FinalScore s={score} />}
                </div>
                <WatchButtons game={{ key: watchKey(g.name, g.sport ?? '', date), name: g.name }} />
              </li>
            );
          })}
        </ul>
        {!nba.schedule.games.length && <p className="mt-1 text-[11px] text-zinc-500">The NBA schedule is not loaded: only NBA games with a bet are listed.</p>}
        {slate.failed && <p className="mt-1 text-[11px] text-zinc-500">Football&apos;s My Slate did not load: only football games with a bet are listed.</p>}
      </section>

      {planned.length > 0 && (
        <section data-testid="rail-planned">
          <h2 className={H}>Planned</h2>
          <ul className="mt-1 space-y-1">
            {planned.map((p) => (
              <li key={p.id} className="flex items-baseline gap-2" data-testid="rail-pick">
                <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">{p.selection}</span>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500"><PlannedOdds p={p} /></span>
                {!notPlaced(p, today) && (
                  <button type="button" className="shrink-0 rounded px-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30" title="Open the bet form with it; saving the bet takes it off the plan" onClick={() => openNew(pickForm([p]), undefined, undefined, undefined, p)}>
                    Place
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {dayNotes[date] && (
        <section data-testid="rail-note">
          <h2 className={H}>Note</h2>
          <DayNoteBlock date={date} />
        </section>
      )}
    </div>
  );
}

/** BT-261: the day in one of the owner's other apps, in a new tab. */
function DayButton({ href, title, testId, children }: { href: string | undefined; title: string; testId: string; children: ReactNode }) {
  return (
    <a className="whitespace-nowrap rounded-md border border-zinc-600 px-2 py-1 text-xs font-semibold text-zinc-200 hover:border-zinc-400 hover:bg-zinc-800 hover:text-white" href={href} target="_blank" rel="noopener noreferrer" title={title} data-testid={testId}>
      {children} <span className="text-zinc-400" aria-hidden>↗</span>
    </a>
  );
}

/** `list` (BT-323): resting on the number (never on the line, BT-371), or reaching it with the keyboard, lists the bets behind it; a click keeps the list. */
function Line({ label, title, testId, list, children }: { label: string; title?: string; testId: string; list?: { kind: ListKind; money: Money }; children: ReactNode }) {
  const popups = useContext(MarkContext);
  const of = list && { game: list.money, team: '', kind: list.kind };
  return (
    <div className="col-span-2 grid grid-cols-subgrid">
      <dt className="text-zinc-400 [overflow-wrap:anywhere]" title={title}>
        {label}
      </dt>
      <dd className="text-right font-semibold tabular-nums" data-testid={testId}>
        {of ? (
          <button
            type="button"
            className="-mx-1.5 cursor-help rounded px-1.5 text-right outline-none hover:bg-zinc-800 focus-visible:ring-1 focus-visible:ring-emerald-500"
            aria-haspopup="dialog"
            data-mark=""
            onMouseEnter={(e) => popups?.show(e.currentTarget, of)}
            onMouseLeave={() => popups?.leave()}
            onClick={(e) => popups?.pin(e.currentTarget, of)}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && popups?.show(e.currentTarget, of, true)}
            onBlur={() => popups?.leave()}
            onKeyDown={intoList}
          >
            {children}
          </button>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

function BetDetail({ row, bets: shown, onClose, onOpen }: { row: BetRow; bets: Bet[]; onClose(): void; onOpen(key: string): void }) {
  const { bets: all, names, dutchNotes, gameLinks, nba, pickMark, update, saveDutchNote, undoGroup } = useApp();
  const [unitsView] = useUnitsView();
  const bets = rowBets(row);
  const card = rowCard(row, { names, dutchNotes, all, unitsView });
  const games = betGames(bets, nba.schedule, nba.teams, names);
  const watching = watchGames(bets, names);
  const marks = gameMarks(linksForBets(gameLinks, bets), bets, nba.schedule, nba.teams, useFindMatch(bets), pickMark);
  // a link pasted by hand is the whole row's
  const pasted = marks.filter((m) => !m.game);
  const money = profitMoney(card.money);
  // units only when every bet is of one size
  const size = bets.every((b) => b.unitSize === bets[0]!.unitSize) ? bets[0]!.unitSize : null;
  const win = toWin(row, all);
  const ifs = row.kind === 'dutch' ? dutchIfs(bets) : [];
  const made = row.kind === 'rollover' ? chainSummary(bets, all).profit : bets.reduce((s, b) => s + ownProfit(b), 0);
  const state = row.kind === 'rollover' ? shotLine(bets, all).text : '';
  const group = row.kind === 'dutch' ? { kind: row.kind, id: row.dutchId } : row.kind === 'rollover' ? { kind: row.kind, id: row.rolloverId } : null;
  const note = group ? dutchNotes[group.id] : undefined;
  const label = row.kind === 'bet' ? row.bet.label : row.kind === 'dutch' ? dutchLabel(note, bets) : rolloverLabel(note);
  const kind = card.tag ?? (row.kind === 'bet' ? (row.bet.type === 'solo' ? 'Solo' : `Combo ×${row.bet.legs.length}`) : 'Ladder');
  const situation = card.situation === 'mixed' ? 'LIVE + PRE' : SITUATION_TEXT[card.situation];
  const books = [...new Set(bets.map((b) => b.book).filter(Boolean))].join(', ');
  // a dutch's or rollover's own notes first, then the ones written on its bets
  const written = group ? bets.filter((b) => b.preAnalysis.trim() || b.postAnalysis.trim()) : [];
  const saveBet = (id: string) => (patch: Partial<Texts>) => void undoGroup('Notes edited', `bet:${id}`, () => update(id, patch, {}).catch(() => undefined));
  return (
    <div className="space-y-4" data-testid="rail-bet">
      <div>
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-base font-semibold text-zinc-100 [overflow-wrap:anywhere]" data-testid="rail-name">
            {card.title} {card.count && <span className="text-xs font-normal text-zinc-500">{card.count}</span>}
            {twinRow(bets, all, dutchNotes) && <TwiceChip />}
          </h2>
          <button type="button" className="rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Back to the day (Esc)" aria-label="Back to the day" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="text-xs text-zinc-500">{[kind, situation, books].filter(Boolean).join(' · ')}</p>
        <div className="-ml-1.5 mt-1 empty:hidden" data-testid="rail-labels">
          {card.noBrainer && <NoBrainerMarks bets={bets} />}
          <AgainChip bets={bets} />
          {row.kind === 'bet' && <ConfidenceMark bet={row.bet} />}
          <OccasionChips tags={groupTags(bets)} />
          {label.trim() && <LabelChip label={label} bets={bets} link={row.kind === 'bet' ? row.bet.labelLink : groupLink(note)} why={row.kind === 'bet' ? whyText(row.bet.label, row.bet.labelReasons, row.bet.labelWhy) : whyText(label, note?.labelReasons)} injury={row.kind === 'bet' ? row.bet.labelInjury : note?.labelInjury} />}
        </div>
      </div>

      {(games.length > 0 || pasted.length > 0) && (
        <ul className="space-y-1" data-testid="rail-bet-games">
          {games.map((g) => {
            const links = marks.filter((m) => m.game === g.key);
            return (
              <li key={g.key} data-testid="rail-bet-game">
                <span className="text-zinc-200">{g.name}</span>
                {watching.filter((w) => w.name === g.name).map((w) => <WatchButtons key={w.key} game={w} row />)}
                <span className="ml-1.5 whitespace-nowrap text-xs tabular-nums text-zinc-500" data-testid="rail-game-when">{whenText(g.day, startTime(g.start))}</span>
                {links.length > 0 && <GameLinkMarks links={links} />}
              </li>
            );
          })}
          {pasted.length > 0 && (
            <li className="-ml-1">
              <GameLinkMarks links={pasted} />
            </li>
          )}
        </ul>
      )}

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5" data-testid="rail-figures">
        <Line label="Stake" title={row.kind === 'rollover' ? 'The first stake: the only money put in' : 'The stake'} testId="rail-bet-stake">
          <span className={MONEY_TEXT[card.money] || 'text-zinc-100'}>{card.stake}</span> <span className="font-normal text-zinc-400">@ <Odds text={card.odds} hint={card.oddsTitle} /></span>
          {row.kind === 'dutch' && <AllWinOdds bets={bets} />}
        </Line>
        {win != null && (
          <Line label="To win" title="The profit if it wins" testId="rail-to-win">
            <ProfitText value={win} money={money} unitSize={size} />
          </Line>
        )}
        {ifs.map((x) => (
          <Line key={x.all ? 'all' : x.wins[0]} label={x.all ? allWinText(x) : `If ${tidyText(betLabel(bets.find((b) => b.id === x.wins[0])!), names)} wins`} title="The whole dutch's profit" testId="rail-if">
            <ProfitText value={x.profit} money={money} unitSize={size} />
          </Line>
        ))}
        {card.pill.tone !== 'pending' && (
          <Line label="Result" title="How it came out" testId="rail-result">
            <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BADGE[card.pill.tone]}`}>{card.pill.label}</span>
            <ProfitText value={made} money={money} unitSize={size} />
          </Line>
        )}
      </dl>
      {state && <p className="text-xs text-sky-300">{state}</p>}
      <CancelledStories bets={bets} />

      <Happened bets={bets} />

      <AngleLines bets={bets} />

      {group ? <Notes notes={dutchTexts(note)} save={(patch) => void saveDutchNote(group.id, patch, group.kind)} /> : <Notes notes={notesOf(bets[0]!)} save={saveBet(bets[0]!.id)} />}
      {written.map((b) => {
        const name = tidyText(b.betText || betLabel(b), names);
        return (
          <section key={b.id} data-testid="rail-part-notes">
            <h3 className="mb-1 text-xs font-semibold text-zinc-300 [overflow-wrap:anywhere]">{name}</h3>
            <Notes of={name} notes={notesOf(b)} save={saveBet(b.id)} />
          </section>
        );
      })}

      <MarketRecords row={row} bets={shown} onOpen={onOpen} />
    </div>
  );
}

/** BT-257: what happened on each pick, with the numbers behind it. */
function Happened({ bets }: { bets: Bet[] }) {
  const { names } = useApp();
  const legs = distinctLegs(bets).map(({ betId, index }) => ({ at: { bet: betId, i: index }, leg: ownLeg(bets.find((b) => b.id === betId)!, index) })).filter(({ leg }) => leg.actual.trim() || leg.facts?.box?.length || minutesText(leg));
  if (!legs.length) return null;
  return (
    <section data-testid="rail-happened">
      <h3 className={H}>What happened</h3>
      <ul className="mt-0.5 space-y-1">
        {legs.map(({ at, leg }) => {
          const check = boxCheck(leg);
          return (
            <li key={leg.id} className="[overflow-wrap:anywhere]">
              <span className="text-zinc-300">{tidyText(leg.selection, names)}</span>
              {leg.actual.trim() && <span className="text-zinc-400"> → {leg.actual}</span>}
              {check && <BoxCheckMark check={check} at={at} />}
              <Extras leg={leg} at={at} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Notes({ notes, save, of }: { notes: Texts; save(patch: Partial<Texts>): void; of?: string }) {
  return (
    <div className="space-y-2">
      {(['pre', 'post'] as const).map((s) => (
        <label key={s} className="block">
          <span className={H}>{SLOT_LABEL[s]}</span>
          <NoteField label={`${SLOT_LABEL[s]} note${of ? `: ${of}` : ''}`} text={notes[SLOT_FIELD[s]]} placeholder={s === 'pre' ? 'Why this bet' : 'What happened'} onSave={(v) => save({ [SLOT_FIELD[s]]: v })} />
        </label>
      ))}
    </div>
  );
}

/** A note, always open to typing and as tall as its text. Leaving it saves; Esc puts back what was there. */
function NoteField({ label, text, placeholder, onSave }: { label: string; text: string; placeholder: string; onSave(v: string): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const now = useRef({ draft, text, onSave });
  useLayoutEffect(() => {
    now.current = { draft, text, onSave };
  });
  const finish = useCallback(() => {
    const { draft: typed, text: was, onSave: put } = now.current;
    now.current.draft = null;
    if (typed != null && typed.trim() !== was.trim()) put(typed.trim());
  }, []);
  // the rail gone (← →, a narrower window) with a note half typed: it is kept
  useEffect(() => finish, [finish]);
  return (
    <textarea
      className="field mt-0.5 block min-h-16 resize-none whitespace-pre-wrap leading-5 [field-sizing:content] [overflow-wrap:anywhere]"
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? text}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        finish();
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        now.current.draft = null;
        setDraft(null);
        e.currentTarget.blur();
      }}
    />
  );
}
