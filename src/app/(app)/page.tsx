'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { useToggleNoBrainer } from '@/components/NoBrainer';
import { BulkBar } from '@/components/BulkBar';
import { useMarquee } from '@/components/useMarquee';
import { rangeKeys, selectedRows, toggleKey, topKey } from '@/lib/selection';
import { onlyBet } from '@/lib/shotRow';
import { mergeHalves } from '@/lib/table';
import { Autocomplete } from '@/components/Autocomplete';
import { BetTable, COLS } from '@/components/BetTable';
import { usePlannedRows } from '@/components/PlannedBets';
import { looseSkips, skipsShown, withSkips } from '@/lib/skippedBets';
import { DateField } from '@/components/BetFormModal';
import { DataTransfer } from '@/components/DataTransfer';
import { LadderReady } from '@/components/LadderReady';
import { RestoreRescale } from '@/components/RestoreRescale';
import { SELECT_ROW } from '@/components/useOpenLadder';
import { useMoneyScope, useUnitsView } from '@/components/Money';
import { isTyping, isUndoKey } from '@/components/Shell';
import { settleBetKey, settleChainKey, useSettle } from '@/components/useSettle';
import { useRollover } from '@/components/useRollover';
import { chainSummary, isLadder } from '@/lib/rollover';
import { parseDateInput, todayISO } from '@/lib/dates';
import { chainDutchIds, countBets, rowBets, rowKey, rowKeyOf } from '@/lib/dutch';
import { useDescriptionControl } from '@/components/Description';
import { filterBets, NO_FILTERS, type Filters } from '@/lib/filters';
import { filterChips, withoutChip, type FilterChip } from '@/lib/filterChips';
import { keyHints } from '@/lib/keyHints';
import { applyGroups, GROUP_LABEL, groupHref, hasDateGroup, matchGroup, parseGroups, withoutGroup, withoutGroups } from '@/lib/groupFilter';
import { daysWithGame } from '@/lib/gamesInvolved';
import { betStart } from '@/lib/boxScore';
import type { GamesControl } from '@/components/BetTable';
import { formatMoney } from '@/lib/money';
import { byMoney } from '@/lib/scope';
import { SETTLE_KEYS, sharedLegOf } from '@/lib/settle';
import { headline } from '@/lib/headline';
import { periodRange, type Period } from '@/lib/period';
import { PeriodSwitch, usePeriod } from '@/components/Period';
import { Headline } from '@/components/Headline';
import { SwingContext, SwingTotal } from '@/components/Swing';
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
  ['Click', 'Select a row'],
  ['Right click', 'The row’s menu: settle, edit, delete… (a day’s heading too; Shift+right click: the browser’s own)'],
  ['Double click', 'Edit a cell'],
  ['↑ ↓', 'Move the selection'],
  ['W L V', 'Won, lost, void'],
  ['C', 'Cash-out (the amount returned, or a % of the full payout)'],
  ['W L', 'On a cash-out: woulda won / lost (again: clear)'],
  ['H J', 'Half-won, half-lost'],
  ['U', 'Show amounts as money or units'],
  ['1-9', 'Dutch: toggle a split that won'],
  ['Enter', 'Dutch: confirm (toggled won, rest lost)'],
  ['0', 'Dutch: none won'],
  ['S', 'Dutch: shared leg lost'],
  ['B', 'Bank a won bet for a rollover; on an open shot, close it'],
  ['A', 'Open shot: add the next leg'],
  ['I', 'Open shot: what if (try a next-leg odd, Enter adds it)'],
  ['T', 'Label and actual result'],
  ['X', 'No brainer on / off (a dutch: the whole dutch)'],
  ['D', 'Description: open / close it under the row'],
  ['Ctrl+Z or Z', 'Undo the last change: add, edit, delete, settle, ladder or rollover step'],
  ['N', 'New bet'],
  ['M', 'Insert money (bankroll)'],
  ['O', 'Odds converter (top bar): type odds in any format, Enter opens New bet with them, Esc clears'],
  ['Drag', 'Select several rows: drag a box over them (start outside the text)'],
  ['Ctrl+click', 'Add or remove a row; Shift+click selects a range'],
  ['Ctrl+A', 'Select every row shown; Esc clears'],
  ['?', 'Show these keys'],
];

const DUTCH_KEYS_HELP = 'A dutch settles with 1-9 to toggle the splits that won, then Enter; 0 (none won), V (void all) or S (shared leg lost).';

/**
 * BT-26: the home page. Headline tiles (BT-55), one row of filters, All / Open / Settled / Banked tabs (BT-95) and the bet table. Settling
 * works from the keyboard on the selected row in any tab, as fast as the old Settle queue: after a settle the next row
 * is selected.
 */
function Bets() {
  const { bets: all, loaded, suggestFor, form, dutchForm, moneyForm, notify, lastUndo, dutchNotes, nba, skippedBets } = useApp();
  // BT-114: a bet's NBA tip-off, to order the Today tab's "Finishing today" rows
  const startOf = useCallback((b: Bet) => betStart(b, nba.schedule, nba.teams), [nba]);
  const [scope] = useMoneyScope();
  const params = useSearchParams();
  const router = useRouter();
  const tabParam = params.get('tab');
  const tab: Tab = parseTab(tabParam);
  // BT-66: the Analytics group filters stay in the address when the tab changes
  const groups = useMemo(() => parseGroups(params), [params]);
  const setTab = (t: Tab) => {
    const q = new URLSearchParams(groupHref(groups).slice(2));
    if (t !== 'all') q.set('tab', t);
    const qs = q.toString();
    // BT-155: a tab opens with nothing selected
    setPicked(null);
    router.replace(qs ? `/?${qs}` : '/', { scroll: false });
  };

  // BT-66: a result in the address (/?result=won) starts the Result filter
  const [f, setF] = useState<Filters>(() => {
    const res = params.get('result');
    return { ...NO_FILTERS, result: (RESULTS as readonly string[]).includes(res ?? '') ? (res as Filters['result']) : '' };
  });
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }));

  const today = todayISO();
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
      router.replace(withoutGroup(q, 'day'), { scroll: false });
    }
    setFromText('');
    setToText('');
  };
  // BT-66: the Analytics group filters select within the period, as the Analytics row counted
  const inPeriod = useMemo(() => filterBets(scoped, { ...NO_FILTERS, ...range }), [scoped, range]);
  const filtered = useMemo(() => filterBets(applyGroups(inPeriod, groups, dutchNotes), { ...f, money: '', from: '', to: '' }), [inPeriod, groups, f, dutchNotes]);
  const groupChips = useMemo(() => groups.map((g) => ({ kind: g.kind, label: `${GROUP_LABEL[g.kind]}: ${matchGroup(inPeriod, g, dutchNotes).label || g.key.replace(/^\u0000/, '')}` })), [groups, inPeriod, dutchNotes]);
  // BT-50: a game picked from a day's games shows only the bets that include it (Esc or × clears it)
  const [gameFilter, setGameFilter] = useState<{ key: string; game: string } | null>(null);
  const [gameDays, setGameDays] = useState<ReadonlySet<string>>(new Set());
  const games = useMemo<GamesControl>(
    () => ({
      days: gameDays,
      toggle: (d) => setGameDays((s) => toggleKey(s, d)),
      pick: (g) => {
        setGameFilter({ key: g.key, game: g.game });
        setGameDays(new Set());
      },
    }),
    [gameDays],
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
    if (groups.length) router.replace(withoutGroups(new URLSearchParams(params.toString())), { scroll: false });
    setF(NO_FILTERS);
    setFromText('');
    setToText('');
    setGameFilter(null);
  };
  const days = useMemo(() => {
    const d = tabDays(filtered, tab, today, startOf);
    return gameFilter ? daysWithGame(d, gameFilter.key) : d;
  }, [filtered, tab, today, gameFilter, startOf]);
  const shown = useMemo(() => tabBets(days), [days]);
  const allKeys = useMemo(() => rowKeys(days), [days]);
  // BT-149: the half of a split shot drawn in the other half's row: the arrows skip it, and picking that row picks both
  const hidden = useMemo(() => new Map(days.flatMap((d) => mergeHalves(d.rows, all, dutchNotes)).flatMap((x) => (x.twin ? [[rowKey(x.twin), rowKey(x.row)] as const] : []))), [days, all, dutchNotes]);
  const keys = useMemo(() => allKeys.filter((k) => !hidden.has(k)), [allKeys, hidden]);
  const withHalves = (ks: string[]) => ks.flatMap((k) => [k, ...[...hidden].flatMap(([half, row]) => (row === k ? [half] : []))]);
  const counts = useMemo(() => ({ today: rowKeys(tabDays(filtered, 'today', today)).length, banked: rowKeys(tabDays(filtered, 'banked', today)).length, settle: settleCount(filtered, today) }), [filtered, today]);
  // BT-55: the headline tiles count the period and the filters (the game filter too), never the tab
  const [unitsView] = useUnitsView();
  const headBets = useMemo(() => (gameFilter ? tabBets(daysWithGame(tabDays(filtered, 'all', today), gameFilter.key)) : filtered), [filtered, gameFilter, today]);
  const head = useMemo(() => headline(headBets, scope, unitsView), [headBets, scope, unitsView]);
  const headCount = countBets(headBets).count;
  const totalCount = countBets(scoped).count;

  // selection: a row key, or a dutch split's "bet:<id>"; nothing until a click, an arrow key or a link picks one (BT-155)
  // the top bar's Banked list opens a shot here: ?tab=banked&sel=rollover:<id>
  const selParam = params.get('sel');
  const [picked, setPicked] = useState<string | null>(selParam);
  const [seenSel, setSeenSel] = useState(selParam);
  if (selParam !== seenSel) {
    setSeenSel(selParam);
    if (selParam) setPicked(selParam);
  }
  // BT-138: "View ladder" and "from <dutch>" inside the log: selects the row again even when the address is the same, and
  // drops the filters typed here when they hide it (the address's own tab and groups go with the address)
  useEffect(() => {
    const onSelect = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      const d = tabDays(filterBets(scoped, { ...f, money: '', from: custom ? range.from : '', to: custom ? range.to : '' }), 'all', today);
      if (!rowKeys(gameFilter ? daysWithGame(d, gameFilter.key) : d).includes(key)) {
        setF(NO_FILTERS);
        setFromText('');
        setToText('');
        setGameFilter(null);
      }
      setPicked(key);
      requestAnimationFrame(() => document.querySelector(`[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest' }));
    };
    window.addEventListener(SELECT_ROW, onSelect);
    return () => window.removeEventListener(SELECT_ROW, onSelect);
  }, [scoped, f, custom, range, gameFilter, today]);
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
  // BT-155: `sel` and `leg` are used once, then leave the address (no reload, no request), so a reload or a bookmark selects nothing
  const legParam = params.get('leg');
  const legDone = useRef<string | null>(null);
  useEffect(() => {
    if (!selParam && !legParam) legDone.current = null;
    if (!loaded || (!selParam && !legParam)) return;
    const mark = `${selParam}|${legParam}`;
    if (legDone.current === mark) return;
    legDone.current = mark;
    if (legParam && selParam?.startsWith('rollover:')) {
      const chain = all.filter((b) => b.rolloverId === selParam.slice(9));
      const odds = Number(legParam);
      if (chain.length && odds > 1) rollover.addLeg(chain, odds);
    }
    const q = new URLSearchParams(params.toString());
    q.delete('sel');
    q.delete('leg');
    window.history.replaceState(null, '', `${window.location.pathname}${q.size ? `?${q}` : ''}`);
  }, [loaded, legParam, selParam, all, rollover, params]);
  const toggleNoBrainer = useToggleNoBrainer();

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
  // BT-97: off by default and not remembered
  const [swingOn, setSwingOn] = useState(false);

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

  // BT-142: the planned bets, over the bets on Open and Today; the search finds them too
  const plannedRows = usePlannedRows(tab === 'open' || tab === 'today', f.text, COLS);

  // BT-146: the skipped bets, each on its day in the table only: no tile, count or key reads them
  const tableDays = useMemo(
    () => (gameFilter || groups.length ? days : withSkips(days, skipsShown(looseSkips(skippedBets, all), scope, { ...f, money: '', ...range }), tab, today)),
    [days, gameFilter, groups, skippedBets, all, scope, f, range, tab, today],
  );

  const [help, setHelp] = useState(false);
  // BT-59: the selected row's keys; a click presses the key, through the same handler as the keyboard
  const hints = useMemo(() => keyHints(selected, all), [selected, all]);
  const press = (key: string) => handler.current(new KeyboardEvent('keydown', { key, cancelable: true }));
  // BT-27: the row whose label / actual editor is open; it never opens on its own (settling stays W / L / V)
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
        return setPicked(moveKey(keys, navKey(selected), k === 'ArrowDown' ? 1 : -1));
      }
      if (k === 'Escape') {
        if (help) setHelp(false);
        else if (multi.size) setMulti(new Set());
        else if (gameFilter) setGameFilter(null);
        else setPicked(null);
        return;
      }
      // BT-45: while several rows are selected the single-row keys do nothing, so a stray key cannot settle many bets
      if (multiActive && k !== 'z') return;
      if (k === 'z') {
        e.preventDefault();
        return settle.undo();
      }
      if (!selected) return;
      if (k === 't') {
        e.preventDefault();
        // BT-148: a rollover's only bet: T is the bet's own (the rollover's label is in the ⋯ menu)
        const only = selected.startsWith('rollover:') ? shown.filter((b) => b.rolloverId === selected.slice(9)) : [];
        const bet = only.length ? onlyBet(only) : null;
        return setAnnotating(bet ? `bet:${bet.id}` : selected);
      }
      // BT-47: D opens or closes the selected row's description (a split: its dutch's)
      if (k === 'd') {
        e.preventDefault();
        const r = allRows.find((x) => rowKey(x) === navKey(selected));
        if (r) desc.toggle(rowKey(r), rowBets(r));
        return;
      }
      // BT-44: X toggles the no brainer mark (a split marks its whole dutch)
      if (k === 'x') {
        e.preventDefault();
        const one = selected.startsWith('bet:') ? byId.get(selected.slice(4)) : undefined;
        const dutchId = selected.startsWith('dutch:') ? selected.slice(6) : one?.dutchId;
        // a ladder's or rollover's row: all its bets
        const chainOn = selected.startsWith('rollover:') ? shown.filter((b) => b.rolloverId === selected.slice(9)) : [];
        const rowBets = chainOn.length ? chainOn : dutchId ? shown.filter((b) => b.dutchId === dutchId) : one ? [one] : [];
        if (!rowBets.length) return notify('X marks a bet, a dutch or a ladder as a no brainer', 'error');
        void toggleNoBrainer(rowBets);
        return;
      }
      // BT-29: a rollover shot, or a bet in one: B banks / closes, A adds a leg, W / L / V settle its pending bet
      const sel = selected.startsWith('bet:') ? byId.get(selected.slice(4)) : undefined;
      const chainId = selected.startsWith('rollover:') ? selected.slice(9) : sel?.rolloverId;
      const chain = chainId ? all.filter((b) => b.rolloverId === chainId) : [];
      if (k === 'b') {
        e.preventDefault();
        if (chain.length && chainSummary(chain).outcome === 'open') return rollover.close(chain);
        // BT-53: on a chain (its row or any of its bets) B banks the chain's last bet
        const target = chain.length ? chainSummary(chain).bets.at(-1) : sel;
        if (target) return rollover.bank(target);
        return notify('B banks a won or positive cash-out bet', 'error');
      }
      if (k === 'a' && chain.length) {
        e.preventDefault();
        return rollover.addLeg(chain);
      }
      // BT-49: I opens or closes the open shot's "what if" box
      if (k === 'i') {
        e.preventDefault();
        if (chain.length && !isLadder(chain) && chainSummary(chain).outcome === 'open') return whatIf.toggle(chainId!);
        return notify('I tries a next-leg odd on an open (banked) shot', 'error');
      }
      if (selected.startsWith('rollover:')) {
        if (!(k in SETTLE_KEYS)) return;
        e.preventDefault();
        return settleChainKey(settle, notify, chain, k);
      }
      if (selected.startsWith('dutch:')) {
        const dutchId = selected.slice(6);
        const bets = shown.filter((b) => b.dutchId === dutchId);
        const pending = bets.filter((b) => b.result === 'pending');
        if (!pending.length) return;
        if (/^[1-9]$/.test(k)) {
          e.preventDefault();
          if (Number(k) <= pending.length) settle.toggleWinner(dutchId, Number(k) - 1);
        } else if (k === 'Enter') {
          e.preventDefault();
          settle.settleDutch(dutchId, bets, settle.winners(dutchId));
        } else if (k === '0') {
          e.preventDefault();
          settle.settleDutch(dutchId, bets, 'none');
        } else if (k === 'v') {
          e.preventDefault();
          settle.settleDutch(dutchId, bets, 'void');
        } else if (k === 's') {
          e.preventDefault();
          const sl = sharedLegOf({ kind: 'dutch', key: dutchId, dutchId, bets, pending });
          if ('error' in sl) notify(sl.error, 'error');
          else settle.settleDutch(dutchId, bets, 'shared');
        } else if (k in SETTLE_KEYS) {
          e.preventDefault();
          notify(DUTCH_KEYS_HELP, 'error');
        }
        return;
      }
      const b: Bet | undefined = byId.get(selected.slice(4));
      if (!b || !(k in SETTLE_KEYS)) return;
      e.preventDefault();
      settleBetKey(settle, notify, b, k, b.dutchId ? shown.filter((x) => x.dutchId === b.dutchId) : [b]);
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

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Bets</h1>
      <RestoreRescale />
      <LadderReady />
      <Headline groups={head} betCount={headCount} totalCount={totalCount} toSettle={counts.settle} openSettle={() => setTab('open')} unitsView={unitsView} other={{ picked: f.other, pick: (k) => set('other', f.other === k ? '' : k) }} period={<PeriodSwitch value={custom ? 'custom' : period} onChange={pickPeriod} />} swing={swingOn ? <SwingContext.Provider value><SwingTotal bets={headBets} testId="period-swing" /></SwingContext.Provider> : undefined} />

      {/* BT-57: Search stays visible; the other filters open from one button, and each one in use is a chip */}
      <div className="flex flex-wrap items-center gap-2" data-testid="filters">
        <input className="field w-80" value={f.text} onChange={(e) => set('text', e.target.value)} placeholder="Search: bet, game, selection" aria-label="Search bets" />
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
          <div className="grid w-[36rem] grid-cols-2 gap-x-3 gap-y-2" data-testid="filters-panel">
            <div className="col-span-2 flex gap-3">
              <F label="From" w="flex-1">
                <DateField value={fromText} onChange={setFromText} aria-label="From date" />
              </F>
              <F label="To" w="flex-1">
                <DateField value={toText} onChange={setToText} aria-label="To date" />
              </F>
            </div>
            <F label="Book" w="min-w-0">
              <Autocomplete value={f.book} onChange={(v) => set('book', v)} getSuggestions={(q) => suggestFor('book', q)} aria-label="Filter book" />
            </F>
            <F label="Sport" w="min-w-0">
              <Autocomplete value={f.sport} onChange={(v) => set('sport', v)} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Filter sport" />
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
              onClick={() => router.replace(withoutGroup(new URLSearchParams(params.toString()), c.kind), { scroll: false })}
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

      <div role="tablist" aria-label="Show" className="flex items-center gap-1 border-b border-zinc-800">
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
            {/* BT-108: the rows placed today */}
            {t === 'today' && counts.today > 0 && (
              <span className="ml-1.5 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-xs font-semibold text-emerald-200" data-testid="today-tab-count" title={`${counts.today} placed or finishing today`}>
                {counts.today}
              </span>
            )}
            {t === 'banked' && counts.banked > 0 && (
              <span className="ml-1.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-xs font-semibold text-sky-200" data-testid="banked-tab-count">
                {counts.banked}
              </span>
            )}
            {t === 'open' && counts.settle > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-black" data-testid="settle-count" title={`${counts.settle} ready to settle`}>
                {counts.settle}
              </span>
            )}
          </button>
        ))}
        <label className={`${settle.canUndo && lastUndo ? '' : 'ml-auto'} mr-3 flex items-center gap-1.5 text-xs text-zinc-400`} title="Open every bet's description under its row (D opens one)">
          <input type="checkbox" checked={desc.switchOn} onChange={(e) => setDescSwitch(e.target.checked)} aria-label="Descriptions" />
          Descriptions
        </label>
        <label className="mr-3 flex items-center gap-1.5 text-xs text-zinc-400" title="Each settled bet's swing: profit if it wins + stake if it loses; summed for each day and the period">
          <input type="checkbox" checked={swingOn} onChange={(e) => setSwingOn(e.target.checked)} aria-label="Show total swing" />
          Show total swing
        </label>
        {settle.canUndo && lastUndo && (
          <button className="ml-auto max-w-md truncate text-xs text-zinc-400 hover:text-white" title={`Undo: ${lastUndo.label} (Ctrl+Z or Z)`} onClick={settle.undo} data-testid="undo-last">
            ↶ Undo: {lastUndo.label} <span className="text-zinc-600">· Ctrl+Z</span>
          </button>
        )}
      </div>

      {/* BT-59: the keys that work on the selected row; its height is kept so the table never jumps */}
      <div className="flex h-6 items-center gap-3 overflow-hidden text-xs text-zinc-400" data-testid="key-hints">
        {!multiActive &&
          hints.map((g, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-zinc-700">·</span>}
              {g.map((k) =>
                k.press ? (
                  <button key={k.keys} className="flex items-center gap-1 rounded px-1 hover:bg-zinc-800 hover:text-white" onClick={() => press(k.press!)} title={`Press ${k.keys}`} data-testid="key-hint">
                    <kbd>{k.keys}</kbd>
                    {k.label}
                  </button>
                ) : (
                  <span key={k.keys} className="flex items-center gap-1 px-1" data-testid="key-hint">
                    <kbd>{k.keys}</kbd>
                    {k.label}
                  </span>
                ),
              )}
            </span>
          ))}
      </div>
      <section ref={tableBox} className="card px-2 pb-2" onClickCapture={onTableClick} onContextMenu={onTableMenu}>
        {loaded ? (
          <SwingContext.Provider value={swingOn}>
          <BetTable
            multi={multi}
            desc={desc}
            whatIf={whatIf}
            games={games}
            top={plannedRows}
            days={tableDays}
            weekly={tab === 'all' || tab === 'settled'}
            selected={selected}
            select={select}
            settle={settle}
            annotating={annotating}
            annotate={setAnnotating}
            rollover={rollover}
            empty={tab === 'today' ? 'No bets placed or finishing today.' : tab === 'open' ? 'Nothing open: every bet is settled.' : tab === 'settled' ? 'Nothing settled yet.' : tab === 'banked' ? 'Nothing banked: Bank a won or cashed-out bet to roll its payout on.' : all.length ? 'No bets match these filters.' : undefined}
          />
          </SwingContext.Provider>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>
        )}
      </section>
      {marquee && <div aria-hidden className="pointer-events-none fixed z-40 rounded-sm border border-sky-400/70 bg-sky-400/10" style={marquee} data-testid="marquee" />}
      {multiActive && <BulkBar rows={multiRows} rollover={rollover} clear={() => setMulti(new Set())} fmt={(n, signed) => formatMoney(n, scope, signed)} />}
      {multiActive && <div aria-hidden className="h-16" />}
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
    <div ref={box} className="relative">
      <button className={button ? 'btn' : 'btn w-9 justify-center'} aria-label={button ? undefined : label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {button ?? icon}
      </button>
      <div role="dialog" aria-label={label} hidden={!open} className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full z-40 mt-1 rounded-md border border-zinc-700 bg-zinc-900 p-3 shadow-xl`}>
        {children}
      </div>
    </div>
  );
}
