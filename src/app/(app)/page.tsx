'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { BulkBar } from '@/components/BulkBar';
import { useMarquee } from '@/components/useMarquee';
import { rangeKeys, selectedRows, toggleKey, topKey } from '@/lib/selection';
import { mergeHalves } from '@/lib/table';
import { Autocomplete } from '@/components/Autocomplete';
import { BetTable, COLS } from '@/components/BetTable';
import { useDayOrder } from '@/components/DayOrder';
import { usePlannedRows } from '@/components/PlannedBets';
import { notPlaced } from '@/lib/plannedBets';
import { pickForm } from '@/lib/planForm';
import { looseSkips, skipsShown, withSkips } from '@/lib/skippedBets';
import { DayRail } from '@/components/DayRail';
import { TABLE_CARD, useRailRoom } from '@/components/railRoom';
import { DateField } from '@/components/DateField';
import { DataTransfer } from '@/components/DataTransfer';
import { LadderReady } from '@/components/LadderReady';
import { RestoreRescale } from '@/components/RestoreRescale';
import { betsOfKey, SELECT_ROW, useWiden } from '@/components/useOpenLadder';
import { useMoneyScope, useUnitsView } from '@/components/Money';
import { isTyping, isUndoKey } from '@/components/Shell';
import { SettleWhen } from '@/components/SettleWhen';
import { useSettle } from '@/components/useSettle';
import { useRollover } from '@/components/useRollover';
import { useNights } from '@/components/useNights';
import { useView } from '@/components/useView';
import { useFolds } from '@/components/useFolds';
import { views, type How } from '@/lib/viewHistory';
import { parseDateInput, todayISO } from '@/lib/dates';
import { isOnDay, type Dated } from '@/lib/dayRail';
import { canNumber, numbersByRow } from '@/lib/countNumbers';
import { chainDutchIds, countBets, rowKey, rowKeyOf } from '@/lib/dutch';
import { useDescriptionControl } from '@/components/Description';
import { betMatches, filterBets, NO_FILTERS, type Filters } from '@/lib/filters';
import { filterChips, withoutChip, type FilterChip } from '@/lib/filterChips';
import { applyGroups, dateGroupRange, GROUP_LABEL, groupHref, hasDateGroup, matchGroup, parseGroups, withoutGroup, withoutGroups } from '@/lib/groupFilter';
import { daysWithGame, hasGame } from '@/lib/gamesInvolved';
import type { Found } from '@/lib/rungsShown';
import { betStart } from '@/lib/boxScore';
import { orderDays } from '@/lib/dayOrder';
import { situationOf } from '@/lib/situation';
import type { GamesControl } from '@/components/BetTable';
import { formatMoney } from '@/lib/money';
import { byMoney } from '@/lib/scope';
import { headline } from '@/lib/headline';
import { periodRange, type Period } from '@/lib/period';
import { PeriodSwitch, SWING_START, usePeriod, useStoredFlag } from '@/components/Period';
import { Headline } from '@/components/Headline';
import { SwingContext, SwingTotal, type SwingControl } from '@/components/Swing';
import { settleParts } from '@/lib/settleWhen';
import { RESULT_LABEL, RESULTS, type Bet } from '@/lib/types';
import { parseTab, settleCount, moveKey, nextKey, rowKeys, tabBets, tabDays, TAB_LABEL, TAB_TITLE, TABS, type Tab } from '@/lib/view';

export default function BetsPage() {
  // the tab is in the URL (?tab=open), read on the client
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-500">Loading…</p>}>
      <Bets />
    </Suspense>
  );
}

const HELP: [string, string][] = [
  ['Click', 'Select a row; on a wide window it opens at the right (click it again or Esc: back to the day)'],
  ['Right click', 'The row’s menu: settle, edit, delete… (a day’s heading too; Shift+right click: the browser’s own)'],
  ['Double click', 'Edit a cell'],
  ['↑ ↓', 'Move the selection'],
  ['U', 'Show amounts as money or units'],
  ['Ctrl+Z', 'Undo the last change: add, edit, delete, settle, ladder or rollover step'],
  ['N', 'New bet'],
  ['M', 'Insert money (bankroll)'],
  ['O', 'Odds converter (top bar): type odds in any format, Enter opens New bet with them, Esc clears'],
  ['Drag', 'Select several rows: drag a box over them (start outside the text)'],
  ['Ctrl+click', 'Add or remove a row; Shift+click selects a range'],
  ['Ctrl+A', 'Select every row shown; Esc clears'],
  ['?', 'Show these keys'],
];

const NO_DAYS: string[] = [];

/** BT-211: the page goes to a day's band; false when the table does not have that day. */
const scrollToDay = (date: string) => {
  const band = document.querySelector(`[data-testid=day-header][data-date="${date}"]`);
  band?.scrollIntoView({ block: 'start' });
  return !!band;
};

/**
 * BT-26: the home page. Headline tiles (BT-55), one row of filters, All / Open / Planned / Settled / Banked tabs (BT-95, BT-164) and the bet table. Settling
 * is by mouse, on the row's buttons or its right-click menu (BT-156: no letter settles, labels or marks a bet); after a
 * settle of the selected row the next one is selected.
 */
function Bets() {
  const { bets: all, loaded, suggestFor, listFor, form, dutchForm, moneyForm, lastUndo, dutchNotes, nba, names, skippedBets, watched, plannedBets, openNew, notify } = useApp();
  // BT-114: a bet's NBA tip-off, to order the Today tab's "Finishing today" rows
  const startOf = useCallback((b: Bet) => betStart(b, nba.schedule, nba.teams), [nba]);
  const [scope] = useMoneyScope();
  const params = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = parseTab(tabParam);
  // BT-66: the Analytics group filters stay in the address when the tab changes
  const groups = useMemo(() => parseGroups(params), [params]);
  const setTab = (t: Tab) => {
    const q = new URLSearchParams(groupHref(groups).slice(2));
    if (t !== 'all') q.set('tab', t);
    const qs = q.toString();
    // BT-163: each tab is a step of ← →
    if (t !== tab) views.go(qs ? `/?${qs}` : '/');
    // BT-155: a tab opens with nothing selected
    setPicked(null);
    setDetail(null);
  };

  // BT-66: a result in the address (/?result=won) starts the Result filter
  const [startF] = useState<Filters>(() => {
    const res = params.get('result');
    return { ...NO_FILTERS, result: (RESULTS as readonly string[]).includes(res ?? '') ? (res as Filters['result']) : '' };
  });
  // BT-163: a change of filter is a step of ← → (a text typed in one go is one)
  const [f, setF] = useView<Filters>('filters', startF);
  useEffect(() => {
    if (startF.result) setF((x) => x, 'quiet');
  }, [startF, setF]);
  const [fromText, setFromText] = useView('from', '');
  const [toText, setToText] = useView('to', '');
  const set = <K extends keyof Filters>(k: K, v: Filters[K], how?: How) => setF((x) => ({ ...x, [k]: v }), how);

  const today = todayISO();
  // BT-378: what the Today tab holds
  const isToday = useCallback((b: Dated) => isOnDay(b, today, nba.schedule, nba.teams), [today, nba]);
  const scoped = useMemo(() => byMoney(all, scope), [all, scope]);
  // BT-56: the period picks the dates; typed From / To dates override it (the switch shows Custom)
  const [period, setPeriod] = usePeriod();
  // BT-69: a Calendar day or week in the address picks its own dates (the switch shows Custom)
  const dated = hasDateGroup(groups);
  const custom = dated || !!(fromText.trim() || toText.trim());
  const range = useMemo(
    () => (dated ? { from: '', to: '' } : custom ? { from: parseDateInput(fromText) ?? '', to: parseDateInput(toText) ?? '' } : periodRange(period, today)),
    [dated, custom, fromText, toText, period, today],
  );
  const pickPeriod = (p: Period) => {
    setPeriod(p);
    if (dated) {
      const q = new URLSearchParams(params.toString());
      q.delete('week');
      views.go(withoutGroup(q, 'day'));
    }
    setFromText('');
    setToText('');
  };
  // BT-66: the Analytics group filters select within the period, as the Analytics row counted
  const inPeriod = useMemo(() => filterBets(scoped, { ...NO_FILTERS, ...range }), [scoped, range]);
  // BT-331
  const { nightOf } = useNights(groups.some((g) => g.kind === 'b2b'), scoped);
  const filtered = useMemo(() => filterBets(applyGroups(inPeriod, groups, dutchNotes, watched, nightOf), { ...f, money: '', from: '', to: '' }), [inPeriod, groups, f, dutchNotes, watched, nightOf]);
  const groupChips = useMemo(() => groups.map((g) => ({ kind: g.kind, label: `${GROUP_LABEL[g.kind]}: ${matchGroup(inPeriod, g, dutchNotes, watched, nightOf).label || g.key.replace(/^\u0000/, '')}` })), [groups, inPeriod, dutchNotes, watched, nightOf]);
  // BT-50: a game picked from a day's games shows only the bets that include it (Esc or × clears it)
  const [gameFilter, setGameFilter] = useView<{ key: string; game: string } | null>('game', null);
  const [gameDays, setGameDays] = useView<string[]>('game-days', NO_DAYS);
  const games = useMemo<GamesControl>(
    () => ({
      days: new Set(gameDays),
      toggle: (d) => setGameDays((s) => [...toggleKey(new Set(s), d)]),
      pick: (g) => {
        setGameFilter({ key: g.key, game: g.game });
        setGameDays([]);
      },
    }),
    [gameDays, setGameDays, setGameFilter],
  );
  // BT-57: the filters in use, as chips
  const [filtersOpen, setFiltersOpen] = useState(false);
  const chips = filterChips(f, { from: fromText, to: toText }, gameFilter?.game ?? null);
  const clearChip = (k: FilterChip['key']) => {
    if (k === 'game') setGameFilter(null);
    else if (k === 'from') setFromText('');
    else if (k === 'to') setToText('');
    else setF((x) => withoutChip(x, k));
  };
  const clearAll = () => {
    if (groups.length) views.go(withoutGroups(new URLSearchParams(params.toString())));
    setF(NO_FILTERS);
    setFromText('');
    setToText('');
    setGameFilter(null);
  };
  // BT-269: the bets the search, the filters and the game land on by themselves: a ladder's earlier rung among them opens
  const found = useMemo<Found | null>(() => {
    const own = { ...f, money: '' as const, ...(custom ? range : { from: '', to: '' }) };
    if (!groups.length && !gameFilter && !Object.entries(own).some(([k, v]) => k !== 'other' && !!v.trim())) return null;
    const inGroups = groups.map((g) => new Set(matchGroup(inPeriod, g, dutchNotes, watched, nightOf).bets.map((b) => b.id)));
    const hits = scoped.filter(betMatches(own)).filter((b) => inGroups.every((ids) => ids.has(b.id)) && (!gameFilter || hasGame(b, gameFilter.key)));
    return { ids: new Set(hits.map((b) => b.id)), text: !!f.text.trim(), mark: JSON.stringify([own, groups, gameFilter?.key ?? '']) };
  }, [scoped, inPeriod, f, custom, range, groups, gameFilter, dutchNotes, watched, nightOf]);
  // BT-203: the order of each day's bets, before the keys, so the arrows follow what is drawn
  const order = useDayOrder();
  const situation = useMemo(() => situationOf(all), [all]);
  const days = useMemo(() => {
    const d = tabDays(filtered, tab, today, startOf, isToday);
    return orderDays(gameFilter ? daysWithGame(d, gameFilter.key) : d, order.order, { ...nba, names, situation });
  }, [filtered, tab, today, gameFilter, startOf, isToday, order.order, nba, names, situation]);
  const shown = useMemo(() => tabBets(days), [days]);
  const allKeys = useMemo(() => rowKeys(days), [days]);
  // BT-149: the half of a split shot drawn in the other half's row: the arrows skip it, and picking that row picks both
  const hidden = useMemo(() => new Map(days.flatMap((d) => mergeHalves(d.rows, all, dutchNotes)).flatMap((x) => (x.twin ? [[rowKey(x.twin), rowKey(x.row)] as const] : []))), [days, all, dutchNotes]);
  const keys = useMemo(() => allKeys.filter((k) => !hidden.has(k)), [allKeys, hidden]);
  const withHalves = (ks: string[]) => ks.flatMap((k) => [k, ...[...hidden].flatMap(([half, row]) => (row === k ? [half] : []))]);
  const counts = useMemo(() => ({ today: rowKeys(tabDays(filtered, 'today', today, undefined, isToday)).length, banked: rowKeys(tabDays(filtered, 'banked', today)).length, settle: settleCount(filtered, today) }), [filtered, today, isToday]);
  // BT-55: the headline tiles count the period and the filters (the game filter too), never the tab
  const [unitsView] = useUnitsView();
  const headBets = useMemo(() => (gameFilter ? tabBets(daysWithGame(tabDays(filtered, 'all', today), gameFilter.key)) : filtered), [filtered, gameFilter, today]);
  // BT-251: a won bet that became a ladder's first rung counts on its own day, so the record needs the dates too
  const recordRange = useMemo(() => {
    const g = groups.find((x) => x.kind === 'day' || x.kind === 'week');
    return (g && dateGroupRange(g)) ?? range;
  }, [groups, range]);
  const head = useMemo(() => headline(headBets, scope, unitsView, recordRange), [headBets, scope, unitsView, recordRange]);
  // BT-284: "Number them", for the wins or the losses it was switched on for: off again once another filter, or none, is on
  const [numberedAs, setNumberedAs] = useView<string>('numbered', '');
  const numbered = canNumber(f.other) && numberedAs === f.other;
  useEffect(() => {
    if (numberedAs && !numbered) setNumberedAs('', 'quiet');
  }, [numberedAs, numbered, setNumberedAs]);
  const numbers = useMemo(() => (numbered && canNumber(f.other) ? numbersByRow(headBets, scope, f.other, recordRange) : null), [numbered, f.other, headBets, scope, recordRange]);
  const headCount = countBets(headBets, recordRange).count;
  const totalCount = countBets(scoped).count;

  // selection: a row key, or a dutch split's "bet:<id>"; nothing until a click, an arrow key or a link picks one (BT-155)
  // the top bar's Banked list opens a shot here: ?tab=banked&sel=rollover:<id>
  const selParam = params.get('sel');
  // BT-163: selecting a row is no step, but Back to a view selects its row again
  const [picked, setPickedAs] = useView<string | null>('row', null);
  const setPicked = useCallback((k: string | null) => setPickedAs(k, 'quiet'), [setPickedAs]);
  // BT-169: the bet shown in the rail at the right of the table; like the selected row, no step of ← →
  const wide = useRailRoom();
  const [detail, setDetailAs] = useView<string | null>('detail', null);
  const setDetail = useCallback((k: string | null) => setDetailAs(k, 'quiet'), [setDetailAs]);
  // BT-168: "Hide legs" folds every row with lines under it
  const folds = useFolds(true);
  const { reveal } = folds;
  // BT-269: a link to a ladder's bet opens what hides it
  const revealKey = useCallback(
    (key: string) => {
      const b = key.startsWith('rollover:') ? undefined : betsOfKey(key, all)[0];
      if (b?.rolloverId) reveal(all.filter((x) => x.rolloverId === b.rolloverId), b.id);
    },
    [all, reveal],
  );
  // BT-138: "View ladder" and "from <dutch>" inside the log: selects the row again even when the address is the same, and
  // drops the filters typed here when they hide it (the address's own tab and groups go with the address)
  useEffect(() => {
    const onSelect = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      const d = tabDays(filterBets(scoped, { ...f, money: '', from: custom ? range.from : '', to: custom ? range.to : '' }), 'all', today);
      // a rung's or a split's own key: its ladder's or dutch's row is the one in the list
      const b = key.startsWith('bet:') ? betsOfKey(key, scoped)[0] : undefined;
      const rows = rowKeys(gameFilter ? daysWithGame(d, gameFilter.key) : d);
      if (!rows.includes(key) && !(b && rows.includes(rowKeyOf(b, chainDutchIds(scoped))))) {
        setF(NO_FILTERS);
        setFromText('');
        setToText('');
        setGameFilter(null);
      }
      setPicked(key);
      revealKey(key);
      requestAnimationFrame(() => document.querySelector(`[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest' }));
    };
    window.addEventListener(SELECT_ROW, onSelect);
    return () => window.removeEventListener(SELECT_ROW, onSelect);
  }, [scoped, f, custom, range, gameFilter, today, setF, setFromText, setToText, setGameFilter, setPicked, revealKey]);
  const byId = useMemo(() => new Map(shown.map((b) => [b.id, b])), [shown]);
  const valid = (k: string | null) => !!k && (keys.includes(k) || (k.startsWith('bet:') && byId.has(k.slice(4))));
  // one of a hidden half's is its row
  const rowOf = (k: string | null) => {
    const b = k?.startsWith('bet:') ? byId.get(k.slice(4)) : undefined;
    return !b || allKeys.includes(k!) ? k : b.dutchId || b.rolloverId ? rowKeyOf(b, chainDutchIds(shown)) : k;
  };
  // BT-154: a row picked by a right-click is under the mouse: scrolling to it would close its menu
  const stay = useRef<string | null>(null);
  const select = (k: string, here = false) => {
    stay.current = here ? k : null;
    setPicked(k);
  };
  const target = hidden.get(rowOf(picked) ?? '') ?? picked;
  const selected = valid(target) ? target : null;
  // ↑ ↓ from a split move from its dutch
  const navKey = rowOf;
  const keysRef = useRef(keys);
  const selRef = useRef(selected);
  useEffect(() => {
    keysRef.current = keys;
    selRef.current = selected;
  });
  const settle = useSettle({
    settled: (k) => {
      if (selRef.current !== k) return;
      const next = nextKey(keysRef.current, k);
      if (next) setPicked(next);
    },
    restored: (k) => setPicked(k),
  });
  const rollover = useRollover(settle);
  // BT-49: the banked shot whose "what if" box is open
  const [whatIfId, setWhatIfId] = useState<string | null>(null);
  const whatIf = useMemo(() => ({ openId: whatIfId, toggle: (id: string) => setWhatIfId((x) => (x === id ? null : id)), close: () => setWhatIfId(null) }), [whatIfId]);
  // BT-49: the top bar's Banked list places a leg here: ?tab=banked&sel=rollover:<id>&leg=<odds> opens "+ Add leg"
  // BT-155: `sel` and `leg` are used once, then leave the address so a reload or a bookmark selects nothing.
  // Through the router, never history.replaceState: Next may still be loading this page, and an address changed behind its back made it reload the whole page
  const legParam = params.get('leg');
  // BT-260: `also`: the other ticked shots the same leg goes on
  const alsoParam = params.get('also');
  const router = useRouter();
  const legDone = useRef<string | null>(null);
  const widen = useWiden();
  useEffect(() => {
    if (!selParam && !legParam) legDone.current = null;
    if (!loaded || (!selParam && !legParam)) return;
    const mark = `${selParam}|${legParam}|${alsoParam}`;
    if (legDone.current === mark) return;
    legDone.current = mark;
    if (selParam) {
      setPicked(selParam);
      revealKey(selParam);
    }
    // BT-170: a link from the whiteboard shows its bet whatever the switches remember
    const linked = selParam && !tabParam ? betsOfKey(selParam, all) : [];
    if (linked.length) widen(linked);
    if (legParam && selParam?.startsWith('rollover:')) {
      const chain = all.filter((b) => b.rolloverId === selParam.slice(9));
      const odds = Number(legParam);
      const others = (alsoParam ?? '').split(',').filter(Boolean).map((id) => all.filter((b) => b.rolloverId === id));
      if (chain.length && odds > 1) {
        if (others.length) rollover.addToMany([chain, ...others], odds);
        else rollover.addLeg(chain, odds);
      }
    }
    const q = new URLSearchParams(params.toString());
    q.delete('sel');
    q.delete('leg');
    q.delete('also');
    router.replace(q.size ? `/?${q}` : '/', { scroll: false });
  }, [loaded, legParam, alsoParam, selParam, tabParam, all, rollover, params, setPicked, revealKey, widen, router]);

  // BT-171: "Place" on the whiteboard's planned picks: /?place=<id> opens the bet window with that pick, once
  const placeParam = params.get('place');
  const placeDone = useRef<string | null>(null);
  useEffect(() => {
    if (!placeParam) placeDone.current = null;
    if (!loaded || !placeParam || placeDone.current === placeParam) return;
    placeDone.current = placeParam;
    const pick = plannedBets.find((p) => p.id === placeParam);
    if (pick) openNew(pickForm([pick]), undefined, undefined, undefined, pick);
    else notify('That pick is not on the plan any more', 'error');
    const q = new URLSearchParams(params.toString());
    q.delete('place');
    router.replace(q.size ? `/?${q}` : '/', { scroll: false });
  }, [loaded, placeParam, params, plannedBets, openNew, notify, router]);

  // BT-45: several rows selected at once (drag, Ctrl / Shift+click, Ctrl+A); the single keyboard row stays as it was
  const [multiRaw, setMulti] = useState<ReadonlySet<string>>(new Set());
  const multi = useMemo(() => new Set([...multiRaw].filter((k) => allKeys.includes(k))), [multiRaw, allKeys]);
  const multiActive = multi.size >= 2;
  const allRows = useMemo(() => days.flatMap((d) => d.rows), [days]);
  const multiRows = useMemo(() => selectedRows(allRows, multi), [allRows, multi]);
  const anchor = useRef<string | null>(null);
  const dragBase = useRef<ReadonlySet<string>>(new Set());
  const tableBox = useRef<HTMLElement>(null);
  const lineToRow = (lineKey: string) => topKey(keys, lineKey, (id) => byId.get(id));
  const marquee = useMarquee(tableBox, (lines, additive, first) => {
    if (first) dragBase.current = additive ? multi : new Set();
    const picked = lines.map(lineToRow).filter((k): k is string => !!k);
    setMulti(new Set([...dragBase.current, ...withHalves(picked)]));
  });
  const onTableClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    const tr = t.closest<HTMLElement>('tr[data-key]');
    if (!tr) return;
    const k = lineToRow(tr.dataset.key!);
    if (!k) return;
    const add = e.ctrlKey || e.metaKey;
    if ((add || e.shiftKey) && !t.closest('input, textarea, select, button, a, [role=button]')) {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) setMulti(new Set([...(add ? multi : []), ...withHalves(rangeKeys(keys, anchor.current ?? navKey(selected), k))]));
      else setMulti(withHalves([k]).reduce<ReadonlySet<string>>(toggleKey, multi.size ? multi : new Set(selected ? withHalves([navKey(selected)!]) : [])));
      anchor.current = k;
      return;
    }
    // a plain click selects one row again
    anchor.current = k;
    if (multi.size) setMulti(new Set());
    // BT-169: a click on the row itself shows it in the rail, one more goes back to the day; a double click edits its cell
    if (wide && e.detail < 2 && !t.closest('a, button, input, textarea, select, label, [role=dialog]')) setDetail(detail === tr.dataset.key ? null : tr.dataset.key!);
  };
  // BT-154: a right-click that opened a row's menu picks that one row, as a plain click does
  const onTableMenu = (e: React.MouseEvent) => {
    const tr = (e.target as HTMLElement).closest<HTMLElement>('tr');
    if (!e.defaultPrevented || !tr || tr.dataset.testid === 'day-header') return;
    const k = tr.dataset.key && lineToRow(tr.dataset.key);
    if (k) anchor.current = k;
    if (multi.size) setMulti(new Set());
  };
  // BT-47: descriptions opened under their rows; the switch opens every row that has one
  const { desc, setSwitch: setDescSwitch } = useDescriptionControl();
  // BT-97: off by default and not remembered; BT-174: Settings can make it start on
  const [swingStart] = useStoredFlag(SWING_START);
  const [swingPick, setSwingOn] = useState<boolean | null>(null);
  const swingOn = swingPick ?? swingStart;
  // BT-175: each day's own switch, kept while the one for every day is on
  const [swingDays, setSwingDays] = useView<string[]>('swing-days', NO_DAYS);
  const swing = useMemo<SwingControl>(() => ({ all: swingOn, days: new Set(swingDays), toggle: (d) => setSwingDays((s) => [...toggleKey(new Set(s), d)]) }), [swingOn, swingDays, setSwingDays]);

  // a click on empty space (outside the table rows and the bar) clears the selection
  useEffect(() => {
    if (!multi.size) return;
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('tr[data-key], [data-testid=bulk-bar], [role=dialog], [role=menu]')) return;
      setMulti(new Set());
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [multi.size]);

  // BT-142, BT-164: the planned bets, on their own tab only; the search finds them there
  // BT-165: the ones never placed are not waiting any more
  const plannedCount = plannedBets.filter((p) => !notPlaced(p, today)).length;
  const planned = usePlannedRows(tab === 'planned', f.text, COLS);

  // BT-146: the skipped bets, each on its day in the table only: no tile, count or key reads them
  const tableDays = useMemo(
    () => (gameFilter || groups.length ? days : withSkips(days, skipsShown(looseSkips(skippedBets, all), scope, { ...f, money: '', ...range }), tab, today, isToday)),
    [days, gameFilter, groups, skippedBets, all, scope, f, range, tab, today, isToday],
  );

  // BT-211: when the open bets settle, under every filter but the dates: a period never leaves a bet out of this line
  const openLine = useMemo(() => {
    if (tab !== 'open') return [];
    const open = filterBets(applyGroups(scoped, groups.filter((g) => g.kind !== 'day' && g.kind !== 'week'), dutchNotes, watched, nightOf), { ...f, money: '', from: '', to: '' });
    const d = tabDays(open, 'open', today);
    return settleParts(gameFilter ? daysWithGame(d, gameFilter.key) : d, open, today);
  }, [tab, scoped, groups, dutchNotes, watched, nightOf, f, today, gameFilter]);
  // a day the period hides: the period goes back to All, and the page goes to the day once it is drawn
  const wantDay = useRef<string | null>(null);
  const goToDay = (date: string) => {
    if (scrollToDay(date)) return;
    wantDay.current = date;
    pickPeriod('all');
  };
  useEffect(() => {
    if (wantDay.current && (tab !== 'open' || scrollToDay(wantDay.current))) wantDay.current = null;
  }, [tableDays, tab]);

  const [help, setHelp] = useState(false);
  // BT-27: the row whose label / actual editor is open; it never opens on its own (settling never opens it)
  const [annotating, setAnnotating] = useState<string | null>(null);
  const handler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    handler.current = (e) => {
      if (form || dutchForm || moneyForm || isTyping(e)) return;
      if ((e.target as HTMLElement | null)?.closest?.('[role=dialog], [role=menu]')) return;
      if (isUndoKey(e)) {
        e.preventDefault();
        return settle.undo();
      }
      // BT-45: Ctrl+A selects every row in the current tab and filters
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        return setMulti(new Set(allKeys));
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === '?') {
        e.preventDefault();
        return setHelp((h) => !h);
      }
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        const to = moveKey(keys, navKey(selected), k === 'ArrowDown' ? 1 : -1);
        if (detail) setDetail(to);
        return setPicked(to);
      }
      if (k === 'Escape') {
        if (help) setHelp(false);
        else if (multi.size) setMulti(new Set());
        else if (wide && detail) {
          setDetail(null);
          setPicked(null);
        } else if (gameFilter) setGameFilter(null);
        else setPicked(null);
        return;
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (selected && stay.current !== selected) document.querySelector(`[data-key="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
    stay.current = null;
  }, [selected]);

  // BT-169, BT-219: on a wide window the day rail stands at the right, from the page's top down; the table keeps its width
  return (
    <div className={wide ? 'flex items-start gap-3' : ''}>
    <div className={`space-y-3 ${wide ? `${TABLE_CARD} shrink-0` : ''}`}>
      <h1 className="sr-only">Bets</h1>
      <RestoreRescale />
      <LadderReady />
      <Headline groups={head} betCount={headCount} totalCount={totalCount} toSettle={counts.settle} openSettle={() => setTab('open')} unitsView={unitsView} other={{ picked: f.other, pick: (k) => set('other', f.other === k ? '' : k) }} numbering={canNumber(f.other) ? { on: numbered, set: (on) => setNumberedAs(on ? f.other : '') } : null} period={<PeriodSwitch value={custom ? 'custom' : period} onChange={pickPeriod} />} swing={swingOn ? <SwingContext.Provider value><SwingTotal bets={headBets} testId="period-swing" /></SwingContext.Provider> : undefined} />

      {/* BT-57: Search stays visible; the other filters open from one button, and each one in use is a chip */}
      <div className="relative flex flex-wrap items-center gap-2" data-testid="filters">
        <input className="field w-80 slim:w-64" value={f.text} onChange={(e) => set('text', e.target.value, 'typing:text')} placeholder="Search: bet, game, selection" aria-label="Search bets" />
        <Popover
          label="Filters"
          align="left"
          button={
            <>
              Filters
              {chips.length + groupChips.length > 0 && (
                <span className="ml-1.5 rounded-full bg-emerald-500/25 px-1.5 text-xs font-semibold text-emerald-200" data-testid="filters-count">
                  {chips.length + groupChips.length}
                </span>
              )}
            </>
          }
          open={filtersOpen}
          onOpen={setFiltersOpen}
        >
          <div className="grid w-[36rem] max-w-[calc(100vw-3rem)] grid-cols-2 gap-x-3 gap-y-2" data-testid="filters-panel">
            <div className="col-span-2 flex gap-3">
              <F label="From" w="flex-1">
                <DateField value={fromText} onChange={(v) => setFromText(v, 'typing:from')} aria-label="From date" />
              </F>
              <F label="To" w="flex-1">
                <DateField value={toText} onChange={(v) => setToText(v, 'typing:to')} aria-label="To date" />
              </F>
            </div>
            <F label="Book" w="min-w-0">
              <Autocomplete value={f.book} onChange={(v) => set('book', v, 'typing:book')} openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)} aria-label="Filter book" />
            </F>
            <F label="Sport" w="min-w-0">
              <Autocomplete value={f.sport} onChange={(v) => set('sport', v, 'typing:sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Filter sport" />
            </F>
            <F label="Type" w="min-w-0">
              <select className="field" value={f.type} onChange={(e) => set('type', e.target.value as Filters['type'])} aria-label="Filter type">
                <option value="">All</option>
                <option value="solo">Solo</option>
                <option value="combination">Combination</option>
                <option value="dutch">Dutch</option>
              </select>
            </F>
            <F label="Situation" w="min-w-0">
              <select className="field" value={f.situation} onChange={(e) => set('situation', e.target.value as Filters['situation'])} aria-label="Filter situation">
                <option value="">All</option>
                <option value="pregame">Pregame</option>
                <option value="live">Live</option>
              </select>
            </F>
            <F label="Result" w="min-w-0">
              <select className="field" value={f.result} onChange={(e) => set('result', e.target.value as Filters['result'])} aria-label="Filter result">
                <option value="">All</option>
                {RESULTS.map((r) => (
                  <option key={r} value={r}>
                    {RESULT_LABEL[r]}
                  </option>
                ))}
              </select>
            </F>
          </div>
        </Popover>
        {chips.map((c) => (
          <span key={c.key} className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 py-0.5 pl-2.5 pr-1 text-xs text-zinc-200" data-testid={c.key === 'game' ? 'game-filter' : 'filter-chip'}>
            {c.label}
            <button
              className="rounded-full px-1 text-zinc-400 hover:bg-zinc-700 hover:text-white"
              aria-label={`Clear ${c.label}`}
              title={c.key === 'game' ? 'Show every bet again (Esc)' : 'Clear this filter'}
              onClick={() => clearChip(c.key)}
              data-testid={c.key === 'game' ? 'game-filter-clear' : undefined}
            >
              ×
            </button>
          </span>
        ))}
        {/* BT-66: the filters an Analytics row opened with */}
        {groupChips.map((c) => (
          <span key={c.kind} className="inline-flex items-center gap-1 rounded-full border border-emerald-700/60 bg-emerald-950/40 py-0.5 pl-2.5 pr-1 text-xs text-emerald-100" data-testid="filter-chip" data-group={c.kind}>
            {c.label}
            <button
              className="rounded-full px-1 text-zinc-400 hover:bg-zinc-700 hover:text-white"
              aria-label={`Clear ${c.label}`}
              title="Clear this filter"
              onClick={() => views.go(withoutGroup(new URLSearchParams(params.toString()), c.kind))}
            >
              ×
            </button>
          </span>
        ))}
        {(chips.length > 0 || groupChips.length > 0 || f.text) && (
          <button className="text-xs text-zinc-400 hover:text-white" onClick={clearAll}>
            Clear
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Popover label="Export and import" icon="⋯">
            <DataTransfer vertical />
          </Popover>
        <Popover label="Keyboard shortcuts" icon="?" open={help} onOpen={setHelp}>
          <dl className="grid w-72 grid-cols-[6rem_1fr] gap-x-3 gap-y-1 text-xs" data-testid="key-help">
            {HELP.map(([k, l]) => (
              <Fragment key={k}>
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd className="text-zinc-300">{l}</dd>
              </Fragment>
            ))}
          </dl>
        </Popover>
        </div>
      </div>

      <div role="tablist" aria-label="Show" className="flex items-center gap-1 slim:flex-wrap border-b border-zinc-800">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === t ? 'border-emerald-500 font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            onClick={() => setTab(t)}
            title={TAB_TITLE[t]}
          >
            {TAB_LABEL[t]}
            {/* BT-108, BT-378: the rows on today's games */}
            {t === 'today' && counts.today > 0 && (
              <span className="ml-1.5 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-xs font-semibold text-emerald-200" data-testid="today-tab-count" title={`${counts.today} on today's games`}>
                {counts.today}
              </span>
            )}
            {t === 'banked' && counts.banked > 0 && (
              <span className="ml-1.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-xs font-semibold text-sky-200" data-testid="banked-tab-count">
                {counts.banked}
              </span>
            )}
            {/* BT-164 */}
            {t === 'planned' && plannedCount > 0 && (
              <span className="ml-1.5 rounded-full bg-indigo-500/25 px-1.5 py-0.5 text-xs font-semibold text-indigo-200" data-testid="planned-tab-count" title={`${plannedCount} planned`}>
                {plannedCount}
              </span>
            )}
            {t === 'open' && counts.settle > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-black" data-testid="settle-count" title={`${counts.settle} ready to settle`}>
                {counts.settle}
              </span>
            )}
          </button>
        ))}
        <label className={`${settle.canUndo && lastUndo ? '' : 'ml-auto'} mr-3 flex items-center gap-1.5 text-xs text-zinc-400`} title="Open every bet's description under its row (the ¶ mark opens one)">
          <input type="checkbox" checked={desc.switchOn} onChange={(e) => setDescSwitch(e.target.checked)} aria-label="Descriptions" />
          Descriptions
        </label>
        <label className="mr-3 flex shrink-0 items-center gap-1.5 text-xs text-zinc-400" title="Show every dutch, rollover, combination and rung of a ladder as its main line only (a row's own arrow still opens it)">
          <input type="checkbox" checked={folds.hide} onChange={(e) => folds.setHide(e.target.checked)} />
          Hide legs
        </label>
        <label className="mr-3 flex items-center gap-1.5 text-xs text-zinc-400" title="Each settled bet's swing: profit if it wins + stake if it loses; summed for each day and the period">
          <input type="checkbox" checked={swingOn} onChange={(e) => setSwingOn(e.target.checked)} aria-label="Show total swing" />
          Show total swing
        </label>
        {settle.canUndo && lastUndo && (
          <button className="ml-auto max-w-md truncate text-xs text-zinc-400 hover:text-white" title={`Undo: ${lastUndo.label} (Ctrl+Z)`} onClick={settle.undo} data-testid="undo-last">
            ↶ Undo: {lastUndo.label} <span className="text-zinc-600">· Ctrl+Z</span>
          </button>
        )}
      </div>

      {tab === 'open' && loaded && <SettleWhen parts={openLine} onDay={goToDay} />}

      <section ref={tableBox} className="card px-2 pb-2" onClickCapture={onTableClick} onContextMenu={onTableMenu}>
        {loaded ? (
          <BetTable
            multi={multi}
            desc={desc}
            whatIf={whatIf}
            games={games}
            swing={swing}
            order={order}
            numbers={numbers}
            top={planned.rows}
            days={tableDays}
            hideLegs
            found={found}
            weekly={tab === 'all' || tab === 'settled'}
            selected={selected}
            select={select}
            settle={settle}
            annotating={annotating}
            annotate={setAnnotating}
            rollover={rollover}
            empty={tab === 'today' ? "No bets on today's games." : tab === 'open' ? 'Nothing open: every bet is settled.' : tab === 'planned' ? (planned.any ? '' : plannedBets.length ? 'No planned bets match this search.' : 'Nothing planned: write a bet down in the line above.') : tab === 'settled' ? 'Nothing settled yet.' : tab === 'banked' ? 'Nothing banked: Bank a won or cashed-out bet to roll its payout on.' : all.length ? 'No bets match these filters.' : undefined}
          />
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>
        )}
      </section>
      {marquee && <div aria-hidden className="pointer-events-none fixed z-40 rounded-sm border border-sky-400/70 bg-sky-400/10" style={marquee} data-testid="marquee" />}
      {multiActive && <BulkBar rows={multiRows} rollover={rollover} clear={() => setMulti(new Set())} fmt={(n, signed) => formatMoney(n, scope, signed)} />}
      {multiActive && <div aria-hidden className="h-16" />}
    </div>
    {wide && loaded && <DayRail bets={scoped} open={detail} onClose={() => setDetail(null)} onOpen={setDetail} game={gameFilter?.key ?? null} onGame={setGameFilter} />}
    </div>
  );
}

function F({ label, w, children }: { label: string; w: string; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-0.5 ${w}`}>
      <span className="text-[11px] text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

/** A small button with a panel under it (the "⋯" export menu, the "?" keys). Stays mounted, so an import keeps its file box. */
function Popover({ label, icon, button, align = 'right', children, open: controlled, onOpen }: { label: string; icon?: string; button?: ReactNode; align?: 'left' | 'right'; children: ReactNode; open?: boolean; onOpen?(o: boolean): void }) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = onOpen ?? setOwn;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open, setOpen]);
  return (
    <div ref={box} className={`relative ${align === 'left' ? 'slim:static' : ''}`}>
      <button className={button ? 'btn' : 'btn w-9 justify-center'} aria-label={button ? undefined : label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {button ?? icon}
      </button>
      <div role="dialog" aria-label={label} hidden={!open} className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full z-40 mt-1 rounded-md border border-zinc-700 bg-zinc-900 p-3 shadow-xl`}>
        {children}
      </div>
    </div>
  );
}
