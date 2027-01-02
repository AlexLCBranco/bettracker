'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { ProfitText } from '@/components/BetTable';
import { FixOldBets } from '@/components/FixOldBets';
import { LineHits } from '@/components/LineHits';
import { BigSwings } from '@/components/BigSwings';
import { SwingList } from '@/components/SwingList';
import { AngleBets } from '@/components/AngleBets';
import { BankedWins } from '@/components/BankedWins';
import { WhoTab } from '@/components/WhoTab';
import { BadInfoSection, LeftOut, useJudged } from '@/components/BadInfo';
import { SpotsTab } from '@/components/SpotsTab';
import { SMALL_TITLE, SmallMark } from '@/components/SmallSample';
import { GoingBackLine } from '@/components/GoingBack';
import { LabelLines } from '@/components/LabelLines';
import { SkippedBox } from '@/components/Skipped';
import { skipsShown } from '@/lib/skippedBets';
import { overtimeSummary } from '@/lib/overtimeSummary';
import { breakdown, vsNeeds, comboReport, DIMENSION_LABEL, DIMENSIONS, dimensionTitle, isSmallSample, NBA_ONLY, nightLegs, onMixedParts, partBySport, sortRows, type Dimension, type LegRecord, type Row, type SortKey } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { dutchHitReport } from '@/lib/hits';
import { dutchSituationRows, dutchStats, dutchTypeRows, onlyDutchSplits, onlyDutchType, splitSizes, type TypeRow } from '@/lib/dutchStats';
import { ladderItems, ladderRecord } from '@/lib/ladderLog';
import { DUTCH_TYPE_LABEL, DUTCH_TYPES, type DutchType } from '@/lib/dutchNotes';
import { formatMoney, formatOdds, type MoneyScope } from '@/lib/money';
import { byMoney } from '@/lib/scope';
import { onlyDutchSituation, onlySituation, SITUATION_VIEW_LABEL, type SituationView } from '@/lib/situation';
import { LadderEnds } from '@/components/LadderEnds';
import { ladderEnds } from '@/lib/ladderEnds';
import { CopyPicture, PictureFilters } from '@/components/CopyPicture';
import { OnlyTag, situationGroups, SituationProvider, SituationSwitch } from '@/components/OnlySituation';
import { useMoneyScope, useUnitsView } from '@/components/Money';
import { asUnitBets, formatUnits } from '@/lib/units';
import { ProfitChart } from '@/components/ProfitChart';
import { Tile } from '@/components/Tile';
import { formatPercent } from '@/lib/stats';
import { cashoutVerdict } from '@/lib/woulda';
import { BetsPopup } from '@/components/BetsPopup';
import { AnalyticsHeadline, recordFigure, type AnalyticsGroup, type RecordPick } from '@/components/Headline';
import { countBehind } from '@/lib/who';
import { moneyGroups, netBoxes } from '@/lib/headline';
import { bestWorst } from '@/lib/bestWorst';
import { cumulativeProfit, summarize, summarizeUnits } from '@/lib/stats';
import { filterBets, NO_FILTERS } from '@/lib/filters';
import { periodRange, previousRange } from '@/lib/period';
import { todayISO } from '@/lib/dates';
import { PeriodSwitch, usePeriod, useStoredFlag } from '@/components/Period';
import { vsText } from '@/lib/headline';
import { groupHref, type GroupFilter, type GroupKind } from '@/lib/groupFilter';
import Link from 'next/link';
import { FindStat, SectionChips, useLanding } from '@/components/FindStat';
import { TAB_LABEL, TABS, type Section, type Tab } from '@/lib/analyticsSections';
import { useNights } from '@/components/useNights';
import { useView } from '@/components/useView';
import { views } from '@/lib/viewHistory';
import { CalendarView, OPEN_DAY } from '@/components/CalendarView';
import { isMonth } from '@/lib/calendar';

const COLUMNS: { key: SortKey; label: string; title?: string }[] = [
  { key: 'bets', label: 'Bets' },
  { key: 'wagered', label: 'Wagered', title: 'Total stake, pending included' },
  { key: 'profit', label: 'Profit', title: 'Settled bets only' },
  { key: 'roi', label: 'ROI', title: 'Profit / settled stake' },
  { key: 'winRate', label: 'Win rate', title: 'Won / (won + lost)' },
  // BT-71
  { key: 'needs', label: 'Needs', title: 'Win rate needed to break even: the average of 1 / odds over the same bets (a dutch at its combined odds)' },
];

const tone = (n: number | null) => (n == null || n === 0 ? 'text-zinc-400' : n > 0 ? 'text-emerald-400' : 'text-red-400');

// BT-67: the chosen tab is in the address (/analytics?tab=dutches)
const parseTab = (v: string | null): Tab => (TABS.includes(v as Tab) ? (v as Tab) : 'overview');

export default function AnalyticsPage() {
  // the tab is in the URL, read on the client
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-500">Loading…</p>}>
      <Analytics />
    </Suspense>
  );
}

function Analytics() {
  const { bets: all, loaded, dutchNotes, names, skippedBets, watched } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const tab = parseTab(params.get('tab'));
  // BT-139: the Ladders tab is the Ladders page now; its old address goes there
  const moved = params.get('tab') === 'ladders';
  useEffect(() => {
    if (moved) router.replace('/ladders');
  }, [moved, router]);
  // BT-163: each tab, month and opened day is a step of ← →
  const [, setDay] = useView<string | null>(OPEN_DAY, null);
  const setTab = (x: Tab) => {
    // BT-209: from someone's page, back to the lists
    if (x === 'who' && params.get('id')) return views.go('/analytics?tab=who');
    if (x === tab) return setDay(null);
    views.go(x === 'overview' ? '/analytics' : `/analytics?tab=${x}`);
    setDay(null, 'quiet');
  };
  // BT-14: real and hypothetical money never mix unless "Both" is picked
  const [scope] = useMoneyScope();
  const inMoney = useMemo(() => byMoney(all, scope), [all, scope]);
  // BT-204: pregame or live bets only, for every section; it starts on All each time, so a filtered page is never a surprise
  const [view, setView] = useView<SituationView>('situation', 'all');
  const scoped = useMemo(() => onlySituation(inMoney, view), [inMoney, view]);
  const only = situationGroups(view);
  // BT-63: the period (shared with the Bets page and remembered) applies to the whole page
  const [period, setPeriod] = usePeriod();
  const [dutchMore, setDutchMore] = useStoredFlag('bettracker:dutch-more');
  // BT-85: the Dutches block's tiles and tables for one type only (null = every dutch)
  const [dutchKind, setDutchKind] = useView<DutchType | null>('dutch-type', null);
  // BT-330: and for one number of splits (null = any)
  const [dutchSize, setDutchSize] = useView<string | null>('dutch-splits', null);
  const today = todayISO();
  const range = useMemo(() => periodRange(period, today), [period, today]);
  const money = useMemo(() => filterBets(scoped, { ...NO_FILTERS, ...range }), [scoped, range]);
  // BT-146
  const skips = useMemo(() => skipsShown(skippedBets, scope, { ...NO_FILTERS, ...periodRange(period, today), situation: view === 'all' ? '' : view }), [skippedBets, scope, period, today, view]);
  const prevRange = useMemo(() => previousRange(period, today), [period, today]);
  const previous = useMemo(() => (prevRange ? filterBets(scoped, { ...NO_FILTERS, ...prevRange }) : null), [scoped, prevRange]);
  // BT-38: the units view counts every amount in units (ROI and win rate do not change), when all bets have a unit size
  const [unitsView] = useUnitsView();
  const unitBets = useMemo(() => (unitsView ? asUnitBets(money) : null), [unitsView, money]);
  const bets = unitBets?.bets ?? money;
  // BT-104
  const ot = useMemo(() => overtimeSummary(bets), [bets]);
  const writer = (u: typeof unitBets) => (n: number, signed = false, m: MoneyScope = scope) => (u ? formatUnits(n / u.per, signed) : formatMoney(n, m, signed));
  const fmt = writer(unitBets);
  // BT-69: the Calendar has its own month (in the address), over every bet of the money scope, not the period
  const month = isMonth(params.get('month')) ? params.get('month')! : today.slice(0, 7);
  const setMonth = (m: string | null) => views.go(m ? `/analytics?tab=calendar&month=${m}` : '/analytics?tab=calendar');
  const calUnits = useMemo(() => unitsView && !!asUnitBets(scoped), [unitsView, scoped]);
  const calFmt = (n: number, signed = false, m: MoneyScope = scope) => (calUnits ? formatUnits(n, signed) : formatMoney(n, m, signed));
  const [dim, setDim] = useView<Dimension>('by', 'sport');
  const [sort, setSort] = useView<SortKey>('sort', 'natural');
  // BT-332: one step, whatever it takes to get there
  const land = useLanding(tab);
  const goTo = (s: Section) => {
    if (s.tab !== tab || params.get('id')) setTab(s.tab);
    if (s.dim) {
      setDim(s.dim);
      setSort('natural');
    }
    if (s.more) setDutchMore(true);
    land(s);
  };

  // BT-331
  const { nightOf, reading } = useNights(tab === 'overview' && dim === 'b2b', bets);
  // BT-342: what judges him leaves out the bets placed on bad information, unless he counts them; the money figures never do
  const clean = useJudged(bets);
  const cleanMoney = useJudged(money);
  const cleanScoped = useJudged(scoped);
  const judges = dim === 'market' || dim === 'noBrainer';
  const rows = useMemo(() => breakdown(judges ? clean : bets, dim, dutchNotes, watched, range, nightOf), [judges, clean, bets, dim, dutchNotes, watched, range, nightOf]);
  const nightRows = useMemo(() => (dim === 'b2b' && nightOf ? nightLegs(bets, nightOf) : []), [bets, dim, nightOf]);
  // BT-229: the Ladder row's hover: the Ladders page's second net
  const ladderHint = useMemo(() => {
    if (dim !== 'type') return '';
    const { winsLost, netWithWins } = ladderRecord(ladderItems(bets));
    return `Net counting wins put in: ${fmt(netWithWins, true)} (${fmt(winsLost)} of dutch wins lost on ladders)`;
  }, [bets, dim, fmt]);
  // missing ROI / win rate ("-") always last; BT-61: Shot's sub-rows stay under it
  const sorted = useMemo(() => sortRows(rows, sort), [rows, sort]);
  // BT-140: Part of game has one block per sport (with one sport only, the plain table); the bars share one scale
  const blocks = useMemo(() => (dim === 'part' ? partBySport(bets, range) : []), [bets, dim, range]);
  const split = blocks.length > 1;
  const maxAbsProfit = Math.max(...(split ? blocks.flatMap((b) => b.rows) : rows.filter((r) => !r.parent)).map((r) => Math.abs(r.profit)), 0);
  const combos = useMemo(() => comboReport(bets), [bets]);
  // BT-204: the Dutches section goes by each dutch's own splits, a ladder's rung too, so it filters the bets itself
  const dutchMoney = useMemo(() => onlyDutchSituation(filterBets(inMoney, { ...NO_FILTERS, ...periodRange(period, today) }), view), [inMoney, period, today, view]);
  const dutchUnits = useMemo(() => (unitsView ? asUnitBets(dutchMoney) : null), [unitsView, dutchMoney]);
  const dutchBets = dutchUnits?.bets ?? dutchMoney;
  const dutchFmt = writer(dutchUnits);
  // what the block's switches say, for the links of all its rows (a row's own kind goes last, and wins)
  const dutchOnly: GroupFilter[] = [
    ...(view === 'all' ? [] : [{ kind: 'dutchSituation' as const, key: view }]),
    ...(dutchKind ? [{ kind: 'dutchType' as const, key: dutchKind }] : []),
    ...(dutchSize ? [{ kind: 'dutchSplits' as const, key: dutchSize }] : []),
  ];
  const dutchSaid = [dutchKind && DUTCH_TYPE_LABEL[dutchKind], dutchSize && `${dutchSize} splits`];
  const said = view === 'all' ? '' : `${SITUATION_VIEW_LABEL[view].toLowerCase()} `;
  // the one picked stays, whatever the period has
  const sizes = useMemo(() => [...new Set([...splitSizes(dutchBets), ...(dutchSize ? [dutchSize] : [])])].sort((a, b) => Number(a) - Number(b)), [dutchBets, dutchSize]);
  const sized = useMemo(() => onlyDutchSplits(dutchBets, dutchSize), [dutchBets, dutchSize]);
  const typed = useMemo(() => onlyDutchType(sized, dutchKind, dutchNotes), [sized, dutchKind, dutchNotes]);
  const hits = useMemo(() => dutchHitReport(typed), [typed]);
  const dutches = useMemo(() => dutchStats(typed), [typed]);
  const byType = useMemo(() => dutchTypeRows(sized, dutchNotes), [sized, dutchNotes]);
  const bySituation = useMemo(() => dutchSituationRows(typed), [typed]);
  const verdict = useMemo(() => cashoutVerdict(bets), [bets]);
  const profitScope: MoneyScope = scope === 'bonus' ? 'real' : scope;
  // BT-62: the headline, per money type (scope All: side by side, never summed), in units when it can
  const head = useMemo<AnalyticsGroup[]>(
    () =>
      moneyGroups(money, scope).map((g) => {
        const u = unitsView ? asUnitBets(g.bets) : null;
        const { best, worst } = bestWorst(u?.bets ?? g.bets, dutchNotes, range);
        const inUnits = (s: typeof best) => (s && u ? { ...s, profit: s.profit / u.per } : s);
        // BT-63: the same money type over the previous period, counted the same way (none without settled bets)
        const prevBets = previous ? moneyGroups(previous, scope).find((p) => p.money === g.money)?.bets ?? [] : [];
        const prevUnits = unitsView ? summarizeUnits(prevBets, prevRange ?? undefined) : null;
        const comparable = prevBets.some((b) => b.result !== 'pending') && !!prevUnits === !!u;
        return { money: g.money, units: !!u, summary: (u && summarizeUnits(g.bets, range)) ?? summarize(g.bets, range), ends: ladderEnds(g.bets, range), curve: cumulativeProfit(u?.bets ?? g.bets).map((p) => p.cumulative), boxes: netBoxes(g.bets, !!u), best: inUnits(best), worst: inUnits(worst), previous: comparable ? (prevUnits ?? summarize(prevBets, prevRange ?? undefined)) : null };
      }),
    [money, previous, scope, unitsView, dutchNotes, range, prevRange],
  );

  // BT-381
  const inForce = useMemo(() => ({ money: scope, period, situation: view, today }), [scope, period, view, today]);

  // BT-284: the wins or the losses clicked in the record; "Number them" goes with them, so it is off again once they are closed
  const [record, setRecord] = useView<(RecordPick & { numbered?: boolean }) | null>('record-figure', null);
  const behind = useMemo(() => {
    const g = tab === 'overview' && record && moneyGroups(money, scope).find((x) => x.money === record.money);
    return g ? countBehind(g.bets, record.kind, range, names) : null;
  }, [tab, record, money, scope, range, names]);

  if (!loaded || moved) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;

  return (
    <SituationProvider value={view}>
    <PictureFilters value={inForce}>
    <div className="space-y-6 small:space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold" title="Where your profit comes from. Profit, ROI and win rate count settled bets only.">Analytics</h1>
          <p className="text-sm text-zinc-400 small:hidden">Where your profit comes from. Profit, ROI and win rate count settled bets only.</p>
        </div>
        {/* BT-63: the same period switch as the Bets page, for the whole page */}
        {/* BT-69: the Calendar moves by month itself, so the period switch is hidden there */}
        <div className="flex flex-wrap items-center gap-2">
          <FindStat go={goTo} />
          <SituationSwitch view={view} onChange={setView} />
          {tab !== 'calendar' && <PeriodSwitch value={period} onChange={setPeriod} />}
        </div>
      </div>

      <div role="tablist" aria-label="Sections" className="flex flex-wrap items-center gap-1 border-b border-zinc-800">
        {TABS.map((x) => (
          <button
            key={x}
            role="tab"
            aria-selected={tab === x}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === x ? 'border-emerald-500 font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            onClick={() => setTab(x)}
          >
            {TAB_LABEL[x]}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <SectionChips go={goTo} without={[...(skips.length ? [] : ['Skipped bets']), ...(bets.some((b) => b.angle) ? [] : ['Angle bets'])]} />
          <AnalyticsHeadline
            groups={head}
            picked={record}
            pick={setRecord}
            vs={(g, k) => {
              const v = vsText(g, k);
              return v && (
                <p className={`mt-1 text-[11px] tabular-nums ${v.tone}`} data-testid={`an-${k === 'winRate' ? 'winrate' : k}-vs`} title={v.title}>
                  {v.text}
                </p>
              );
            }}
          />
          {record && behind && <BetsPopup key={recordFigure(record)} figure={recordFigure(record)} of={behind} numbering={{ on: !!record.numbered, set: (on) => setRecord({ ...record, numbered: on }) }} close={() => setRecord(null)} />}
          {/* BT-26: moved here from the dashboard */}
          <section className="card p-5" data-testid="performance">
            <CopyPicture what="Performance Over Time" />
            <h2 className="mb-3 font-semibold">
              Performance Over Time
              <OnlyTag />
            </h2>
            <ProfitChart bets={bets} money={scope} per={unitBets?.per} />
          </section>
          {/* BT-96 */}
          <LineHits bets={money} />
          {/* BT-208 */}
          <BigSwings bets={money} units={unitsView} />
          {/* BT-221: all time, so no period, filter or switch but the money */}
          <SwingList />
          {/* BT-104: one line on bets whose game went to overtime */}
          <div className="card space-y-1 px-5 py-3 text-sm text-zinc-400" data-testid="took-lines">
            <p data-testid="ot-line">
              <span className="font-semibold text-zinc-200">Overtime</span>
              <OnlyTag />{' '}
              {ot.bets ? (
                <>
                  <span className="tabular-nums">{ot.bets}</span> {ot.bets === 1 ? 'bet' : 'bets'} in overtime games · OT won <span className="tabular-nums text-emerald-400" data-testid="ot-won">{ot.won}</span> · OT lost <span className="tabular-nums text-red-400" data-testid="ot-lost">{ot.lost}</span> · already decided <span className="tabular-nums" data-testid="ot-decided">{ot.decided}</span> · net {fmt(ot.net, true)}, without OT wins <span className="tabular-nums" data-testid="ot-net-no-wins">{fmt(ot.netWithoutOtWins, true)}</span>, without OT losses <span className="tabular-nums" data-testid="ot-net-no-losses">{fmt(ot.netWithoutOtLosses, true)}</span>
                </>
              ) : (
                <span>no bet marked as going to overtime yet (the OT button in a row&apos;s T editor or the bet form)</span>
              )}
            </p>
            <LabelLines bets={bets} money={money} net={ot.net} fmt={fmt} />
            {/* BT-340 */}
            <GoingBackLine bets={bets} money={money} fmt={fmt} />
          </div>

          {/* BT-342 */}
          <BadInfoSection bets={bets} money={money} fmt={fmt} />

          <SkippedBox skips={skips} />

          <section className="card p-5" data-testid="breakdown">
            <div role="tablist" aria-label="Break down by" className="mb-4 flex flex-wrap items-center gap-2" data-no-picture>
              {DIMENSIONS.map((d) => (
                <button
                  key={d}
                  role="tab"
                  aria-selected={dim === d}
                  className={`chip text-sm ${dim === d ? 'border-emerald-500 bg-emerald-500/15 text-white' : ''}`}
                  onClick={() => {
                    setDim(d);
                    setSort('natural');
                  }}
                >
                  {DIMENSION_LABEL[d]}
                </button>
              ))}
              <OnlyTag />
              {rows.length > 0 && <CopyPicture what={`By ${DIMENSION_LABEL[dim].toLowerCase()}`} className="ml-auto" />}
            </div>

            {rows.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">{NBA_ONLY.has(dim) ? 'No NBA bets yet.' : 'No bets yet. Stats appear here once you log some.'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label={`By ${DIMENSION_LABEL[dim].toLowerCase()}`}>
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                      <th className="py-2 pr-3 font-medium">
                        <SortButton active={sort === 'natural'} arrow={false} onClick={() => setSort('natural')}>
                          {dimensionTitle(dim)}
                        </SortButton>
                      </th>
                      {COLUMNS.map((c) => (
                        <th key={c.key} className="px-3 py-2 text-right font-medium" title={c.title}>
                          <SortButton active={sort === c.key} onClick={() => setSort(c.key)}>
                            {c.label}
                          </SortButton>
                        </th>
                      ))}
                      <th className="w-[22%] py-2 pl-3 font-medium" aria-hidden />
                    </tr>
                  </thead>
                  {split ? (
                    blocks.map(({ total, rows: parts }) => {
                      const sport: GroupFilter = { kind: 'sport', key: total.key };
                      const same = { maxAbsProfit, scope, fmt, per: unitBets?.per };
                      return (
                        <tbody key={total.key} data-testid="sport-block">
                          <tr>
                            <th scope="rowgroup" colSpan={COLUMNS.length + 2} className="pb-1 pt-5 text-left text-sm font-semibold text-white" data-testid="sport-heading">
                              {total.label}
                            </th>
                          </tr>
                          {sortRows(parts, sort).map((r) => (
                            <BreakdownRow key={r.key} r={r} {...same} name={`${total.label} ${r.label}`} open={() => router.push(groupHref([...only, sport, { kind: 'part', key: r.key }]))} />
                          ))}
                          <BreakdownRow r={{ ...total, label: 'Total' }} {...same} name={`${total.label} total`} total open={() => router.push(groupHref([...only, sport]))} />
                        </tbody>
                      );
                    })
                  ) : (
                    <tbody>
                      {sorted.map((r) => (
                        <BreakdownRow key={r.key} r={r} maxAbsProfit={maxAbsProfit} scope={scope} fmt={fmt} per={unitBets?.per} hint={dim === 'type' && r.key === 'ladder' ? ladderHint : undefined} open={() => router.push(groupHref([...only, { kind: dim, key: r.key }]))} />
                      ))}
                    </tbody>
                  )}
                </table>
              </div>
            )}
            {/* BT-94: old bets whose text names a half, a quarter or "more (…)" */}
            {dim === 'part' && <div data-no-picture><FixOldBets /></div>}
            {dim === 'part' && bets.some(onMixedParts) && <p className="mt-3 text-xs text-zinc-500" data-testid="mixed-note">A bet with legs on different parts is in none of these lines as a bet: each leg counts in its own, won or lost, with no money.</p>}
            {dim === 'b2b' && reading && <p className="mt-3 text-xs text-zinc-400" role="status" data-testid="b2b-reading">Reading who played for whom from the box scores…</p>}
            {nightRows.length > 0 && (
              <div className="mt-6">
                <LegTable label="Leg record by back-to-back" head="Leg" rows={nightRows} testId="b2b-leg-row" />
                <p className="mt-3 text-xs text-zinc-500">The legs of the Mixed bets, each in its own line, won or lost, with no money.</p>
              </div>
            )}
            {judges && <LeftOut bets={bets} />}
            {dim === 'special' && rows.length > 0 && <p className="mt-3 text-xs text-zinc-500">A bet on two occasions counts in both lines.</p>}
          </section>
          {/* BT-185 */}
          <AngleBets bets={bets} range={range} fmt={(n, signed) => fmt(n, signed, profitScope)} />
        </>
      )}
      {tab === 'calendar' && (
        <CalendarView
          bets={scoped}
          units={calUnits}
          month={month}
          today={today}
          setMonth={setMonth}
          fmt={calFmt}
          openHref={(h) => router.push(h)}
          openWeek={(w) => router.push(groupHref([...only, { kind: 'week', key: w }]))}
        />
      )}
      {/* BT-209 */}
      {tab === 'who' && <><WhoTab id={params.get('id')} bets={cleanMoney} everyPeriod={cleanScoped} units={unitsView} showAll={() => setPeriod('all')} /><LeftOut bets={money} /></>}
      {/* BT-334 */}
      {tab === 'spots' && <><SpotsTab bets={cleanScoped} range={range} today={today} /><LeftOut bets={money} /></>}
      {tab === 'dutches' && (
        <>
          {/* BT-41: dutches as a whole and which of their splits hit; the BT-6 hit tiles live here */}
          <section className="card p-5" data-testid="dutches">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  Dutches
                  <OnlyTag what="dutches" />
                </h2>
                <p className="mb-4 text-sm text-zinc-400">Each dutch is one bet: a win when its net profit is above 0. Money figures count settled dutches only.</p>
              </div>
              {/* BT-85: the block for one type of dutch */}
              <div className="flex flex-wrap items-center gap-3" data-no-picture>
              <div role="group" aria-label="Dutch type" className="flex gap-1" data-testid="dutch-type-filter">
                {([null, ...DUTCH_TYPES] as const).map((k) => (
                  <button key={k ?? 'all'} className={`btn px-2 py-1 text-xs ${dutchKind === k ? 'border-emerald-600 text-white' : ''}`} aria-pressed={dutchKind === k} onClick={() => setDutchKind(k)}>
                    {k ? DUTCH_TYPE_LABEL[k] : 'All'}
                  </button>
                ))}
              </div>
              {/* BT-330 */}
              {sizes.length > 0 && (
                <div role="group" aria-label="Splits" className="flex items-center gap-1" data-testid="dutch-splits-filter">
                  <span className="mr-1 text-xs text-zinc-400">Splits</span>
                  {[null, ...sizes].map((k) => (
                    <button key={k ?? 'all'} className={`btn px-2 py-1 text-xs tabular-nums ${dutchSize === k ? 'border-emerald-600 text-white' : ''}`} aria-pressed={dutchSize === k} title={k ? `Dutches of ${k} splits only` : 'Every number of splits'} onClick={() => setDutchSize(k)}>
                      {k ?? 'All'}
                    </button>
                  ))}
                </div>
              )}
              {/* BT-204: the page's own switch again, next to the types: one setting, so the two never disagree */}
              <SituationSwitch view={view} onChange={setView} label="Pregame or live dutches" />
              <CopyPicture what="Dutches" also={dutchSaid} className="" />
              </div>
            </div>
            {dutches.settled === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500" data-testid="dutches-empty">
                No settled {said}dutches{dutchSize && ` of ${dutchSize} splits`} yet.
              </p>
            ) : (
              <div className="space-y-6">
                {/* BT-68: four numbers first; the other six one click away ("More", remembered) */}
                <div className="flex items-start gap-4">
                  <div className="grid flex-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="dutch-main-tiles">
                    <Tile label="Net profit" value={<span className={tone(dutches.profit)}>{dutchFmt(dutches.profit, true, profitScope)}</span>} sub={`settled ${said}dutches`} testId="dutches-profit" />
                    <Tile label="ROI" value={<span className={tone(dutches.roi)}>{formatPercent(dutches.roi, true)}</span>} sub={`profit / wagered${said && ` · ${said}only`}`} testId="dutches-roi" />
                    <Tile
                      label="Win rate"
                      value={formatPercent(dutches.winRate)}
                      sub={
                        <>
                          {dutches.wins}W / {dutches.losses}L · <span data-testid="dutches-count-value">{dutches.settled}</span> settled{said && ` ${said.trim()}`}
                          {dutches.pending > 0 && ` · ${dutches.pending} pending`}
                        </>
                      }
                      testId="dutches-winrate"
                    />
                    <Tile
                      label="Splits hit"
                      value={`${dutches.splitHits}/${dutches.splitHits + dutches.splitMisses}`}
                      sub={`${formatPercent(dutches.splitHitRate)} hit rate · void left out${said && ` · ${said}only`}`}
                      testId="dutches-splits"
                    />
                  </div>
                  <button data-no-picture className={`btn shrink-0 ${dutchMore ? 'border-emerald-600 text-white' : ''}`} aria-pressed={dutchMore} onClick={() => setDutchMore(!dutchMore)} data-testid="dutch-more">
                    {dutchMore ? 'Less' : 'More'}
                  </button>
                </div>

                {/* BT-367 */}
                <p className="text-sm text-zinc-400" title="Double wins and better: every side of the dutch won, whatever its money went on to" data-testid="dutches-every-side">
                  Won on every side: <span className="font-semibold tabular-nums text-zinc-100">{dutches.everySide.won} of {dutches.everySide.of}</span>
                </p>

                {dutchMore && (
                  <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6" data-testid="dutch-hits">
                    <Tile label="Wagered" value={dutchFmt(dutches.wagered)} sub={`settled ${said}dutches`} testId="dutches-wagered" />
                    <Tile label="Average combined odds" value={dutches.averageOdds == null ? '-' : formatOdds(dutches.averageOdds, 2)} sub="1 / Σ(1 / split odds)" testId="dutches-odds" />
                    <Tile label="All hit" value={String(hits.allHit)} sub={`of ${hits.settled} settled ${said}dutches`} testId="hits-all" />
                    <Tile label="Some hit" value={String(hits.someHit)} sub={hits.settled ? formatPercent(hits.someHit / hits.settled) : '-'} testId="hits-some" />
                    <Tile label="None hit" value={String(hits.noneHit)} sub={hits.settled ? formatPercent(hits.noneHit / hits.settled) : '-'} testId="hits-none" />
                    <Tile
                      label="Sunk by a shared leg alone"
                      value={String(hits.sunkByShared)}
                      sub={hits.noneHit ? `of the ${hits.noneHit} none-hit` : 'no none-hit dutches'}
                      testId="hits-shared"
                    />
                  </div>
                )}

                <div className="grid gap-6 xl:grid-cols-2">
                  {/* BT-85: full width, it has two more columns than the other tables */}
                  <DutchTable label="By type" rows={byType} scope={scope} fmt={dutchFmt} per={dutchUnits?.per} kind="dutchType" also={dutchOnly} said={dutchSaid} extra={TYPE_EXTRA} className="xl:col-span-2" />
                  {/* BT-204 */}
                  <DutchTable label="By situation" rows={bySituation} kind="dutchSituation" also={dutchOnly} said={dutchSaid} extra={TYPE_EXTRA} className="xl:col-span-2" scope={scope} fmt={dutchFmt} per={dutchUnits?.per} />
                  <div data-picture>
                    <CopyPicture what="Dutches: which split hits" also={dutchSaid} />
                    <h3 className="mb-2 text-sm font-medium text-zinc-300">Which split hits</h3>
                    <table className="w-full text-sm" aria-label="Which split hits">
                      <thead>
                        <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                          <th className="py-2 pr-3 font-medium">Position by odds</th>
                          <th className="px-3 py-2 text-right font-medium">Splits</th>
                          <th className="px-3 py-2 text-right font-medium">Hit</th>
                          <th className="px-3 py-2 text-right font-medium">Hit rate</th>
                          <th className="px-3 py-2 text-right font-medium">Avg odds</th>
                          <th className="py-2 pl-3 text-right font-medium" title="Net profit of the dutches where a split in this position hit">
                            Profit when hit
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {dutches.positions.map((p) => (
                          <tr key={p.key} className="border-b border-zinc-900" data-testid="position-row">
                            <td className="whitespace-nowrap py-2 pr-3 text-zinc-100">{p.label}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{p.splits}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{p.hit}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatPercent(p.hitRate)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{p.averageOdds == null ? '-' : formatOdds(p.averageOdds, 2)}</td>
                            <td className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${tone(p.profitWhenHit)}`}>{dutchFmt(p.profitWhenHit, true, profitScope)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* BT-112: by level, for the type chosen above ("Single player · Pepsi level") */}
                  <DutchTable
                    label="By level"
                    rows={dutchKind ? dutches.byLevel.map((r) => ({ ...r, label: `${DUTCH_TYPE_LABEL[dutchKind]} · ${r.label}` })) : dutches.byLevel}
                    scope={scope}
                    fmt={dutchFmt}
                    per={dutchUnits?.per}
                    kind="dutchLevel"
                    also={dutchOnly} said={dutchSaid}
                  />
                  <DutchTable label="By number of splits" rows={dutches.bySplits} scope={scope} fmt={dutchFmt} per={dutchUnits?.per} kind="dutchSplits" also={dutchOnly} said={dutchSaid} />
                  <DutchTable label="By combined odds" rows={dutches.byOdds} scope={scope} fmt={dutchFmt} per={dutchUnits?.per} kind="dutchOdds" also={dutchOnly} said={dutchSaid} />
                </div>
              </div>
            )}
          </section>
        </>
      )}
      {tab === 'combinations' && (
        <>
          <section className="card p-5" data-testid="combos">
            <CopyPicture what="Combinations: which leg lost" />
            <h2 className="font-semibold">
              Combinations: which leg lost
              <OnlyTag />
            </h2>
            <p className="mb-4 text-sm text-zinc-400">Settled combinations with their legs entered. Mark each leg&apos;s result to see what sinks them.</p>
            {combos.settled === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">No settled combinations with legs yet.</p>
            ) : (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <Tile label="Settled combinations" value={String(combos.settled)} sub={`${combos.won}W / ${combos.lost}L`} testId="combo-settled" />
                  <Tile
                    label="Lost by one leg"
                    value={String(combos.lostByOne)}
                    sub={`${fmt(combos.lostByOneStake)} staked${combos.lostUnknown ? ` · ${combos.lostUnknown} lost without leg results` : ''}`}
                    testId="combo-lost-by-one"
                  />
                </div>

                {combos.legsByMarket.length > 0 && (
                  <div>
                    <LegTable label="Leg record by market" head="Market" rows={combos.legsByMarket} testId="leg-market-row" />
                  </div>
                )}

                {combos.oneLegAway.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-medium text-zinc-300">One leg away</h3>
                    <ul className="divide-y divide-zinc-900 text-sm" aria-label="One leg away">
                      {combos.oneLegAway.map(({ bet, leg }) => (
                        <li key={bet.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                          <span className="tabular-nums text-zinc-500">{formatDate(bet.gameDate || bet.placedDate)}</span>
                          <Link href={groupHref([{ kind: 'bet', key: bet.id }])} className="text-zinc-200 hover:underline" data-testid="one-leg-away-link">
                            {bet.betText || `${bet.legs.length} legs`}
                          </Link>
                          <span className="text-zinc-500">
                            @{formatOdds(bet.odds)} · {fmt(bet.stake, false, bet.money)}
                          </span>
                          <span className="ml-auto text-red-400">
                            lost: {[leg.game, leg.market, leg.selection].filter(Boolean).join(' · ') || 'leg'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
      {/* BT-173 */}
      {tab === 'banked' && <BankedWins bets={bets} per={unitBets?.per} fmt={(n, signed, m) => fmt(n, signed, m ?? profitScope)} />}
      {tab === 'cashouts' && (
        <>
          {/* BT-37: what cashing out did, by the would-haves set on cash-outs (W / L on a cashed-out bet) */}
          <section className="card p-5" data-testid="cashout-verdict">
            <CopyPicture what="Cash-outs" />
            {verdict.wouldaWon + verdict.wouldaLost + verdict.notSet === 0 && (
              <p className="mb-3 text-sm text-zinc-500" data-testid="cashouts-empty">
                No cash-outs yet. Press C on a pending bet to cash it out, then W or L for what it would have done.
              </p>
            )}
            <OnlyTag what="cash-outs" />
            <div className="max-w-md">
              <Tile
                label="Cash-out verdict"
                value={verdict.net == null ? '-' : <span className={tone(verdict.net)}>{fmt(verdict.net, true, profitScope)}</span>}
                sub={`${verdict.wouldaWon} woulda won · ${verdict.wouldaLost} woulda lost · ${verdict.notSet} not set`}
                testId="cashout-verdict-net"
              />
            </div>
            <p className="mt-2 text-xs text-zinc-500" data-testid="cashout-verdict-note">
              Saved by cashing out (woulda lost) minus left on the table (woulda won); above 0, cashing out paid.
              {verdict.net != null && ` Saved ${fmt(verdict.saved, false, profitScope)}, left ${fmt(verdict.left, false, profitScope)}.`}
            </p>
          </section>
        </>
      )}
    </div>
    </PictureFilters>
    </SituationProvider>
  );
}

/** `name`: what the row is called to a screen reader when its label alone is not enough. `total`: a block's total line (no bar: the bars compare its rows). */
function BreakdownRow({ r, maxAbsProfit, scope, fmt, per, open, hint, extra, name = r.label, total }: { r: Row; maxAbsProfit: number; scope: MoneyScope; fmt(n: number): string; /** In units: what 1u is of its amounts. */ per?: number; open?(): void; /** Said first on hover. */ hint?: string; extra?: ReactNode; name?: string; total?: boolean }) {
  const width = maxAbsProfit > 0 ? (Math.abs(r.profit) / maxAbsProfit) * 100 : 0;
  // BT-65: a small sample keeps its numbers but loses its colours, and says so on hover and by the count
  const small = isSmallSample(r);
  const vs = vsNeeds(r);
  return (
    <tr
      className={`border-b ${total ? 'border-zinc-800 font-semibold' : 'border-zinc-900'} ${small ? 'opacity-60' : ''} ${open ? 'cursor-pointer hover:bg-zinc-900' : ''}`}
      // BT-66: a click opens the Bets page filtered to this row's bets (the label is also a button, for the keyboard)
      onClick={open}
      data-testid="analytics-row"
      data-sub={r.parent ? 'true' : undefined}
      data-small={small ? 'true' : undefined}
      data-total={total ? 'true' : undefined}
      title={[hint, small ? SMALL_TITLE : open ? 'Show these bets' : ''].filter(Boolean).join(' · ') || undefined}
    >
      <td className={`py-2 pr-3 ${r.parent ? 'pl-6 text-zinc-400' : 'text-zinc-100'}`}>
        {open ? (
          <button className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), open())} aria-label={`Show the bets: ${name}`} data-testid="row-open">
            {r.parent ? `↳ ${r.label}` : r.label}
          </button>
        ) : r.parent ? (
          `↳ ${r.label}`
        ) : (
          r.label
        )}
        {/* BT-251 */}
        {r.own && <span className="ml-2 text-xs text-zinc-500" title="The ladders' own record: in no other count here" data-testid="own-record">own record</span>}
        <LadderEnds ends={r.ends} className="ml-2 text-xs" />
      </td>
      <td className="px-3 py-2 text-right tabular-nums" data-testid="cell-bets">
        {r.bets}
        {r.pending > 0 && <span className="ml-1 text-xs text-zinc-500" title={`${r.pending} pending`}>({r.pending}p)</span>}
        {small && <SmallMark />}
      </td>
      <td className="px-3 py-2 text-right tabular-nums" data-testid="cell-wagered">{fmt(r.wagered)}</td>
      <td className="px-3 py-2 text-right tabular-nums" data-testid="cell-profit">
        <ProfitText value={r.profit} money={scope} units={per ? r.profit / per : null} muted={small} />
      </td>
      <td className={`px-3 py-2 text-right tabular-nums ${small ? 'text-zinc-400' : tone(r.roi)}`} data-testid="cell-roi">{formatPercent(r.roi, true)}</td>
      {/* BT-71: green above the break-even rate, red below; a small sample stays uncoloured */}
      <td className="px-3 py-2 text-right tabular-nums" data-testid="cell-winrate" data-vs={vs && !small ? vs.tone : undefined} title={vs?.text}>
        <span className={small || !vs ? '' : vs.tone === 'above' ? 'text-emerald-400' : vs.tone === 'below' ? 'text-red-400' : ''}>{formatPercent(r.winRate)}</span>{' '}
        <span className="text-xs text-zinc-500">{r.wins}W/{r.losses}L</span>
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-zinc-300" data-testid="cell-needs">
        {formatPercent(r.needs)}
      </td>
      {extra}
      <td className="py-2 pl-3" aria-hidden>
        {!total && (
          <div className="h-2 w-full rounded-full bg-zinc-900">
            <div className={`h-2 rounded-full ${small ? 'bg-zinc-600' : r.profit >= 0 ? 'bg-emerald-500/70' : 'bg-red-500/70'}`} style={{ width: `${width}%` }} />
          </div>
        )}
      </td>
    </tr>
  );
}

/** BT-41: a dutch breakdown, same columns as the page's breakdown table (a dutch as one bet). */
/** BT-85: the "By type" table's two extra columns. */
const TYPE_EXTRA: DutchExtra = {
  heads: [
    { label: 'Avg odds', title: 'Average combined odds of the settled dutches: 1 / Σ(1 / split odds)' },
    { label: 'Splits hit', title: 'Settled splits that won, of all settled splits (void left out)' },
  ],
  cells: (r) => {
    const t = r as TypeRow;
    return (
      <>
        <td className="px-3 py-2 text-right tabular-nums text-zinc-300" data-testid="cell-avg-odds">{t.averageOdds == null ? '-' : formatOdds(t.averageOdds, 2)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-zinc-300" data-testid="cell-splits-hit">
          {t.splitHits}/{t.splitHits + t.splitMisses}
        </td>
      </>
    );
  },
};

type DutchExtra = { heads: { label: string; title: string }[]; cells(r: Row): ReactNode };

function DutchTable({ label, rows, scope, fmt, per, kind, also = [], said, extra, className }: { label: string; rows: Row[]; scope: MoneyScope; fmt(n: number): string; per?: number; kind: GroupKind; also?: GroupFilter[]; /** The same in words, for its picture. */ said?: (string | null)[]; extra?: DutchExtra; className?: string }) {
  const router = useRouter();
  const maxAbsProfit = Math.max(...rows.map((r) => Math.abs(r.profit)), 0);
  return (
    <div className={className} data-picture>
      <CopyPicture what={`Dutches ${label.toLowerCase()}`} also={said} />
      <h3 className="mb-2 text-sm font-medium text-zinc-300">{label}</h3>
      <table className="w-full text-sm" aria-label={label}>
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
            <th className="py-2 pr-3 font-medium">{label.replace(/^By /, '').replace(/^./, (c) => c.toUpperCase())}</th>
            {COLUMNS.map((c) => (
              <th key={c.key} className="px-3 py-2 text-right font-medium" title={c.title}>
                {c.label === 'Bets' ? 'Dutches' : c.label}
              </th>
            ))}
            {extra?.heads.map((h) => (
              <th key={h.label} className="px-3 py-2 text-right font-medium" title={h.title}>
                {h.label}
              </th>
            ))}
            <th className="w-[18%] py-2 pl-3 font-medium" aria-hidden />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <BreakdownRow key={r.key} r={r} maxAbsProfit={maxAbsProfit} scope={scope} fmt={fmt} per={per} open={() => router.push(groupHref([...also, { kind, key: r.key }]))} extra={extra?.cells(r)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How the legs of some bets went: won, lost, and the rate. */
function LegTable({ label, head, rows, testId }: { label: string; head: string; rows: LegRecord[]; testId: string }) {
  return (
    <div data-picture>
      <div className="flex max-w-2xl items-start justify-between gap-3">
        <h3 className="mb-2 text-sm font-medium text-zinc-300">{label}</h3>
        <CopyPicture what={label} className="" />
      </div>
      <table className="w-full max-w-2xl text-sm" aria-label={label}>
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
            <th className="py-2 pr-3 font-medium">{head}</th>
            <th className="px-3 py-2 text-right font-medium">Legs won</th>
            <th className="px-3 py-2 text-right font-medium">Legs lost</th>
            <th className="px-3 py-2 text-right font-medium">Leg win rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => {
            // BT-65: the same small-sample rule, counting settled legs
            const small = isSmallSample({ wins: m.won, losses: m.lost });
            return (
              <tr key={m.key} className={`border-b border-zinc-900 ${small ? 'opacity-60' : ''}`} data-testid={testId} data-small={small ? 'true' : undefined} title={small ? SMALL_TITLE : undefined}>
                <td className="py-2 pr-3">
                  {m.label}
                  {small && <SmallMark />}
                </td>
                <td className={`px-3 py-2 text-right tabular-nums ${small ? 'text-zinc-400' : 'text-emerald-400'}`}>{m.won}</td>
                <td className={`px-3 py-2 text-right tabular-nums ${small ? 'text-zinc-400' : 'text-red-400'}`}>{m.lost}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatPercent(m.winRate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SortButton({ active, arrow = true, onClick, children }: { active: boolean; arrow?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`hover:text-white ${active ? 'text-white' : ''}`} onClick={onClick} aria-pressed={active}>
      {children}
      {active && arrow && ' ↓'}
    </button>
  );
}
