'use client';

// PP board: the board of a PP batch: the picks as cards in columns (Mulling, Small picks, the batch's tiers), typed once and
// dragged about, with the plan on top saying at once whether they make even PPs. The rules are in src/lib/ppBoard.ts and
// src/lib/ppSetups.ts; a card in a tier's column IS a leg of the batch, so Legs, Build and Tickets have it at once.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/components/AppProvider';
import { Autocomplete } from '@/components/Autocomplete';
import { OddsInput } from '@/components/OddsInput';
import { RowMenu, type MenuItem } from '@/components/RowMenu';
import { isTyping } from '@/components/Shell';
import { useView } from '@/components/useView';
import { formatShortDate } from '@/lib/dates';
import { formatMoney, formatOdds, oddsFromText, parseNumber } from '@/lib/money';
import { normalize } from '@/lib/normalize';
import { isMixed, partsOdds, type BatchInput, type PPBatch, type PPTicket } from '@/lib/pp';
import {
  addCards,
  boardState,
  cardText,
  combineCards,
  comboFields,
  duplicateCard,
  editCard,
  losesResult,
  findGame,
  gamesOn,
  learnTeams,
  MAYBE,
  moveCards,
  MULLING,
  parseCard,
  parseLines,
  parseTyped,
  pastLegs,
  restoreCard,
  settleCards,
  sameSnapshot,
  SMALL,
  splitCard,
  TRASH,
  trashCards,
  unpack,
  whyLocked,
  whyNoCombo,
  whyNoSplit,
  withGames,
  writeGame,
  type BoardState,
  type Card,
  type NewCard,
  type Snapshot,
} from '@/lib/ppBoard';
import { mostPaid } from '@/lib/ppBonus';
import { effectiveScheme, fullGameText, gameKeys, generate, majorLevels, preview, repeatText, shotPairRepeats, type PPScheme } from '@/lib/ppBuilder';
import { cardResult, pendingCards, pendingPicks, type PendingPick } from '@/lib/ppPending';
import { drawSetup, pairSmall, searchSetups, type Drawn, type Setup } from '@/lib/ppSetups';
import { tierBorder } from '@/lib/ppTierColor';
import { FromPending } from './FromPending';
import { generatedPatch, Num, ShotsPerPP, type BatchScheme } from './Builder';

interface Step {
  before: Snapshot;
  after: Snapshot;
  label: string;
}
export interface BoardHistory {
  past: Step[];
  future: Step[];
}
export const noHistory: BoardHistory = { past: [], future: [] };

/** A card's own colour, 1 up. */
const TINTS = [
  { name: 'Blue', bar: 'bg-sky-400' },
  { name: 'Purple', bar: 'bg-violet-400' },
  { name: 'Pink', bar: 'bg-pink-400' },
  { name: 'Teal', bar: 'bg-teal-300' },
  { name: 'Orange', bar: 'bg-orange-400' },
  { name: 'White', bar: 'bg-zinc-200' },
];

const KEYS: [string, string][] = [
  ['Click', 'Edit a card'],
  ['Drag', 'Move it; onto the middle of another card: make them one'],
  ['Ctrl + click', 'Pick several cards (or drag a box over them)'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / redo'],
  ['Ctrl + C / Ctrl + V', 'Copy the picked cards / paste lines as cards in the column under the mouse'],
  ['Ctrl + A', 'Pick every card'],
  ['1, 2, 3 …', 'Move the picked cards to that column'],
  ['C', 'Combine the picked cards'],
  ['Delete', 'Picked cards to the trash'],
  ['G', 'Group by game'],
  ['/', 'Search'],
  ['Esc', 'Let go of the picked cards'],
];

const CONTROL = 'input, textarea, select, button, a, label, form, [role=menu], [role=dialog]';
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const newSeed = () => Math.floor(Math.random() * 1e6) + 1;
const odds2 = (n: number) => formatOdds(n, 2);

/** What the mouse does, as the board is now. */
interface Mouse {
  click(id: string, more: boolean): void;
  blank(): void;
  idsFor(id: string): string[];
  canCombine(ids: string[], into: string): boolean;
  dropped(ids: string[], t: Target | null): void;
  boxed(ids: string[], more: string[]): void;
  picked: string[];
  /** By game a card has no place of its own in the column. */
  grouped: boolean;
}

interface Target {
  col: string;
  before: string | null;
  /** The card it would be combined with. */
  into: string | null;
}

export function Board({ batch, save, scheme: outer, steps, setSteps, showPPs }: { batch: PPBatch; save(p: Partial<BatchInput>): unknown; scheme: BatchScheme; steps: BoardHistory; setSteps(f: SetStateAction<BoardHistory>): void; showPPs(): void }) {
  const { bets, batches, nba, sameNames, roster, askRoster, notify, form, dutchForm, moneyForm } = useApp();
  const tiers = batch.tiers;
  const state = useMemo(() => boardState(batch), [batch]);
  const cards = useMemo(() => unpack(state), [state]);
  const [picked, setPickedView] = useView<string[]>('board-picked', []);
  const setPicked = (ids: string[]) => setPickedView(ids, 'quiet');
  const [folded, setFolded] = useView<string[]>('board-folded', []);
  const [byGame, setByGame] = useView('board-by-game', false);
  const [search, setSearch] = useView('board-search', '');
  const [trashOpen, setTrashOpen] = useView('board-trash', false);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [pending, setPending] = useState(false);
  const [paired, setPaired] = useState<{ from: BoardState; seed: number; after: BoardState } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);

  const shot = tiers.at(-1)!;
  const columns = useMemo(() => [{ id: MAYBE, name: MULLING }, { id: SMALL, name: 'Small picks' }, ...tiers], [tiers]);
  const nameOf = (col: string) => columns.find((c) => c.id === col)?.name ?? MULLING;
  // a card left in a tier that is gone stands in Mulling
  const colOf = (c: Card) => (c.col === TRASH || columns.some((x) => x.id === c.col) ? c.col : MAYBE);
  const live = cards.filter((c) => c.col !== TRASH);
  const trash = cards.filter((c) => c.col === TRASH);
  const q = normalize(search);
  const shown = live.filter((c) => !q || normalize([c.selection, c.game, c.note, ...c.parts.map((x) => x.selection)].join(' ')).includes(q));
  const mine = picked.filter((id) => live.some((c) => c.id === id));
  const onPPs = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of batch.tickets) for (const id of t.legIds) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [batch.tickets]);

  // --- saving and undo ---------------------------------------------------------------------------------------------
  const now = (): Snapshot => ({ ...state, tickets: batch.tickets });
  const put = (s: Snapshot) => void save({ legs: s.legs, tickets: s.tickets, board: { ...s.board, ...(state.board.plan ? { plan: state.board.plan } : {}) } });
  const commit = (next: BoardState, label: string, tickets: PPTicket[] = batch.tickets) => {
    const before = now();
    const after = { ...next, tickets };
    if (sameSnapshot(before, after)) return;
    setSteps((h) => ({ past: [...h.past, { before, after, label }].slice(-100), future: [] }));
    put(after);
  };
  const travel = (back: boolean) => {
    const step = back ? steps.past.at(-1) : steps.future.at(-1);
    if (!step) return notify(back ? 'Nothing to undo on the board' : 'Nothing to redo on the board');
    // a leg settled or changed on another tab since: putting the old cards back would lose that
    if (!sameSnapshot(now(), back ? step.after : step.before)) {
      setSteps(noHistory);
      return notify('The picks were changed on another tab since: undo it there', 'error');
    }
    setSteps((h) => (back ? { past: h.past.slice(0, -1), future: [...h.future, step] } : { past: [...h.past, step], future: h.future.slice(0, -1) }));
    setPaired(null);
    put(back ? step.before : step.after);
    notify(`${back ? 'Undone' : 'Done again'}: ${step.label}`);
  };

  // the plan's numbers are kept with the board a moment after the last change
  const planTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const planWaiting = useRef<PPScheme | null>(null);
  const savePlan = useRef<(s: PPScheme) => void>(() => {});
  useEffect(() => {
    savePlan.current = (s) => {
      planWaiting.current = null;
      if (!batch.tickets.length) void save({ board: { ...state.board, plan: { ...s } as unknown as Record<string, unknown> } });
    };
  });
  useEffect(
    () => () => {
      clearTimeout(planTimer.current);
      if (planWaiting.current) savePlan.current(planWaiting.current);
    },
    [],
  );
  const scheme: BatchScheme = {
    ...outer,
    setS: (f) => {
      const next = f(outer.s);
      outer.setS(() => next);
      planWaiting.current = next;
      clearTimeout(planTimer.current);
      planTimer.current = setTimeout(() => savePlan.current(next), 700);
    },
  };

  /** The PPs made: one step of the board's undo, and the numbers are the batch's now (nothing of the plan left to save). */
  const made = (patch: Partial<BatchInput>, used: PPScheme) => {
    clearTimeout(planTimer.current);
    planWaiting.current = null;
    outer.setS(() => used);
    setSteps((h) => ({ past: [...h.past, { before: now(), after: { ...state, tickets: patch.tickets! }, label: `made ${plural(patch.tickets!.length, 'PP')}` }].slice(-100), future: [] }));
    void save(patch);
    showPPs();
  };

  // --- which game --------------------------------------------------------------------------------------------------
  const known = useMemo(() => ({ ...learnTeams(pastLegs(bets, batches), nba, sameNames), roster }), [bets, batches, nba, sameNames, roster]);
  const gameOf = (selection: string, among: Pick<Card, 'selection' | 'game' | 'parts'>[], date = batch.placedDate) => findGame(selection, date, nba, known, sameNames, among);
  const isNba = (game: string) => gamesOn(nba, batch.placedDate).some((g) => g.name === game);
  const gameNames = (text: string) => {
    const t = normalize(text);
    const all = [...gamesOn(nba, batch.placedDate).map((g) => g.name), ...live.flatMap((c) => (c.parts.length ? c.parts : [c]).map((x) => x.game))];
    return [...new Set(all.filter(Boolean))].filter((g) => !t || normalize(g).includes(t)).slice(0, 12);
  };
  // the cards with no game, each with the one it is from when that is sure
  const noGame = useMemo(() => {
    const on = cards.filter((c) => c.col !== TRASH);
    const day = new Set(gamesOn(nba, batch.placedDate).map((g) => g.name));
    return on.flatMap((c) => {
      if (c.game || c.parts.length || onPPs.has(c.id)) return [];
      const game = findGame(c.selection, batch.placedDate, nba, known, sameNames, on);
      return [{ id: c.id, selection: c.selection, game, sport: day.has(game) ? known.sport : '' }];
    });
  }, [cards, onPPs, nba, batch.placedDate, known, sameNames]);
  const findable = noGame.filter((c) => c.game);
  // BT-361: his own bets do not say a player's team: the NBA's rosters may; asked for once per board opened
  const asked = useRef(false);
  const unknown = nba.schedule.games.length > 0 && !roster && noGame.some((c) => !c.game);
  useEffect(() => {
    if (!unknown || asked.current) return;
    asked.current = true;
    void askRoster();
  }, [unknown, askRoster]);
  // a game that becomes known is put on its card by itself, as if it was there when the card was typed (no undo step of its own);
  // never on a card whose game was taken off by hand, nor on one from a bet of another day
  const leave = useRef(new Set<string>());
  useEffect(() => {
    for (const c of cards) if (c.game) leave.current.add(c.id);
    if (editing) return;
    const found = findable.filter((f) => !leave.current.has(f.id));
    if (!found.length) return;
    for (const f of found) leave.current.add(f.id);
    const fill = (s: Snapshot): Snapshot => ({ ...withGames(s, tiers, found), tickets: s.tickets });
    setSteps((h) => ({ past: h.past.map((x) => ({ ...x, before: fill(x.before), after: fill(x.after) })), future: h.future.map((x) => ({ ...x, before: fill(x.before), after: fill(x.after) })) }));
    put(fill(now()));
  });
  const fillGames = () => {
    commit(withGames(state, tiers, findable), `${plural(findable.length, 'game')} filled in`);
  };

  // --- what can be done to cards --------------------------------------------------------------------------------------
  const locked = (ids: string[]) => {
    const why = whyLocked(batch, ids);
    if (why) notify(why, 'error');
    return !!why;
  };
  const add = (lines: { col: string; selection: string; odds: number }[]) => {
    const made: NewCard[] = [];
    for (const l of lines) {
      if (!l.selection) continue;
      const game = gameOf(l.selection, [...live, ...made.map((m) => ({ selection: m.selection, game: m.game ?? '', parts: [] }))]);
      made.push({ ...l, game, sport: game && isNba(game) ? known.sport : '' });
    }
    if (!made.length) return;
    commit(addCards(state, tiers, made), made.length === 1 ? `added ${made[0]!.selection}` : `added ${made.length} cards`);
    const small = made.filter((m) => m.col !== SMALL && m.col !== MAYBE && m.odds > 1 && m.odds < state.board.line);
    if (small.length) notify(`${small.length === 1 ? `${small[0]!.selection} is` : `${small.length} picks are`} under ${odds2(state.board.line)}: in Small picks`);
  };
  const picksOf = useCallback((day: string | null) => pendingPicks(bets, cards.filter((c) => c.col !== TRASH), nba.teams, sameNames, day, batch.placedDate), [bets, cards, nba.teams, sameNames, batch.placedDate]);
  const addPending = (all: PendingPick[]) => {
    setPending(false);
    const picks = all.filter((p) => !p.onBoard);
    const results = new Map(all.flatMap((p) => (p.onBoard ? p.settles.map((id) => [id, cardResult(p.result)] as const) : [])));
    // a bet's own game, written as the board writes it; one that names none is looked for on the bet's own day
    const made = pendingCards(picks, state.board).map((c, i): NewCard => ({ ...c, game: c.game ? writeGame(c.game, nba, picks[i]!.date) : gameOf(c.selection, [], picks[i]!.date) }));
    const next = addCards(settleCards(state, tiers, results), tiers, made);
    // all of them are parked, in their order; one of another day is not looked for on this board's
    if (made.length) next.board.parked.slice(-made.length).forEach((c, i) => picks[i]!.date !== batch.placedDate && leave.current.add(c.id));
    const set = results.size ? `${plural(results.size, 'result')} set` : '';
    commit(next, [made.length ? `added ${plural(made.length, 'pick')}` : '', set].filter(Boolean).join(', ') + ' from the bet log');
    const small = made.filter((m) => m.col === SMALL).length;
    const done = [made.length ? `${plural(made.length, 'pick')} on the board${small ? `, ${small} in Small picks` : ''}` : '', set].filter(Boolean).join(', ');
    notify(`${done}: Ctrl+Z ${results.size ? 'undoes it' : `takes ${made.length === 1 ? 'it' : 'them'} off`}`);
  };
  const move = (ids: string[], col: string, before: string | null = null) => {
    if (col === TRASH) return drop(ids);
    const leaving = !tiers.some((t) => t.id === col);
    if (leaving && locked(ids)) return;
    commit(moveCards(state, tiers, ids, col, before), `moved ${ids.length === 1 ? cards.find((c) => c.id === ids[0])?.selection : `${ids.length} cards`} to ${nameOf(col)}`);
  };
  const drop = (ids: string[]) => {
    if (!ids.length || locked(ids)) return;
    commit(trashCards(state, tiers, ids), `${plural(ids.length, 'card')} to the trash`);
    setPicked([]);
    notify(`${ids.length === 1 ? cards.find((c) => c.id === ids[0])?.selection : `${ids.length} cards`} in the trash: Ctrl+Z puts ${ids.length === 1 ? 'it' : 'them'} back`);
  };
  const combine = (into: string, ids: string[]) => {
    const all = [...new Set([into, ...ids])];
    const why = whyNoCombo(all.map((id) => cards.find((c) => c.id === id)!));
    if (why) return notify(why, 'error');
    if (locked(all)) return;
    commit(combineCards(state, tiers, into, all), `combined ${all.length} cards`);
    setPicked([]);
  };
  const split = (id: string) => {
    if (locked([id])) return;
    const why = whyNoSplit(cards.find((c) => c.id === id)!);
    if (why) return notify(why, 'error');
    commit(splitCard(state, tiers, id), 'split up a card');
  };
  const paint = (ids: string[], tint: number) => {
    const tints = { ...state.board.tints };
    for (const id of ids) {
      if (tint) tints[id] = tint;
      else delete tints[id];
    }
    commit({ ...state, board: { ...state.board, tints } }, 'coloured');
  };
  const copy = (ids: string[]) => {
    const text = live.filter((c) => ids.includes(c.id)).map(cardText).join('\n');
    navigator.clipboard.writeText(text).then(
      () => notify(`${plural(ids.length, 'card')} copied`),
      () => notify('The browser did not let me copy', 'error'),
    );
  };
  const saveEdit = (card: Card, patch: Partial<Card> | null, tint: number) => {
    setEditing(null);
    let s = patch ? editCard(state, tiers, card.id, patch) : state;
    const tints = { ...s.board.tints };
    if (tint) tints[card.id] = tint;
    else delete tints[card.id];
    s = { ...s, board: { ...s.board, tints } };
    commit(s, `changed ${card.selection}`);
    if (patch && losesResult(card, patch)) notify(`It is another pick now, so its result (${card.result}) is off`);
  };
  const pair = (again: boolean) => {
    const from = again && paired ? paired.from : state;
    const seed = again && paired ? paired.seed + 1 : newSeed();
    const r = pairSmall(from, tiers, outer.s, seed);
    if (!r.made.length) return notify(`No two or three of them reach ${odds2(state.board.line)} from different games`, 'error');
    commit(r.state, `paired ${plural(r.made.length, 'card')}`);
    setPaired({ from, seed, after: r.state });
    notify(`${plural(r.made.length, 'pair')} in ${nameOf(shot.id)}${r.left ? `, ${r.left} left over` : ''}`);
  };
  const canShuffle = !!paired && sameSnapshot({ ...paired.after, tickets: [] }, { ...state, tickets: [] });
  const clearPPs = () => {
    const placed = batch.tickets.filter((t) => t.placed).length;
    if (!window.confirm(`Clear the ${batch.tickets.length} PPs of this batch?${placed ? ` ${placed} of them are ticked as placed.` : ''} The picks stay.`)) return;
    commit(state, `cleared ${plural(batch.tickets.length, 'PP')}`, []);
  };

  const open = (id: string) => {
    const c = cards.find((x) => x.id === id);
    if (!c) return;
    // a settled card that is no leg yet (no odds, or parked) is on no other tab
    if (c.result !== 'pending' && state.legs.some((l) => l.id === id)) return notify('Already settled: change it on the Legs tab', 'error');
    setAdding(null);
    setEditing(id);
  };

  // --- mouse: drag, box, click ----------------------------------------------------------------------------------------
  const [drag, setDrag] = useState<{ ids: string[]; target: Target | null } | null>(null);
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const act = useRef<Mouse | null>(null);
  useEffect(() => {
    act.current = {
      click: (id, more) => (more ? setPicked(mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id]) : open(id)),
      blank: () => mine.length && setPicked([]),
      idsFor: (id) => (mine.includes(id) ? live.filter((c) => mine.includes(c.id)).map((c) => c.id) : [id]),
      canCombine: (ids, into) => !whyNoCombo([into, ...ids].map((id) => cards.find((c) => c.id === id)!)),
      dropped: (ids, t) => {
        if (!t) return;
        if (t.into) return combine(t.into, ids);
        move(ids, t.col, t.before);
      },
      boxed: (ids, more) => setPicked([...new Set([...more, ...ids])]),
      picked: mine,
      grouped: byGame,
    };
  });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let start: { x: number; y: number; id: string | null; more: boolean; base: string[] } | null = null;
    let mode: 'none' | 'card' | 'box' = 'none';
    let ids: string[] = [];
    let target: Target | null = null;
    let last = { x: 0, y: 0 };
    let raf = 0;

    const find = (): Target | null => {
      const at = document.elementFromPoint(last.x, last.y);
      const col = at?.closest<HTMLElement>('[data-col]');
      if (!col || !el.contains(col)) return null;
      const over = at?.closest<HTMLElement>('[data-card]');
      const id = over?.dataset.card;
      if (over && id && !ids.includes(id)) {
        const r = over.getBoundingClientRect();
        const f = (last.y - r.top) / r.height;
        if (f > 0.28 && f < 0.72 && act.current!.canCombine(ids, id)) return { col: col.dataset.col!, before: null, into: id };
      }
      // the first card whose middle is under the pointer, so the gaps between cards count too
      const next = act.current!.grouped
        ? undefined
        : [...col.querySelectorAll<HTMLElement>('[data-card]')].find((x) => {
            const r = x.getBoundingClientRect();
            return !ids.includes(x.dataset.card!) && last.y < r.top + r.height / 2;
          });
      return { col: col.dataset.col!, before: next?.dataset.card ?? null, into: null };
    };
    const update = () => {
      if (!start) return;
      if (mode === 'card') {
        if (ghost.current) ghost.current.style.transform = `translate(${last.x + 12}px, ${last.y + 8}px)`;
        const t = find();
        if (JSON.stringify(t) !== JSON.stringify(target)) {
          target = t;
          setDrag({ ids, target });
        }
      } else if (mode === 'box') {
        const x = last.x + window.scrollX;
        const y = last.y + window.scrollY;
        const [x1, x2, y1, y2] = [Math.min(start.x, x), Math.max(start.x, x), Math.min(start.y, y), Math.max(start.y, y)];
        setBox({ left: x1 - window.scrollX, top: y1 - window.scrollY, width: x2 - x1, height: y2 - y1 });
        const hit = [...el.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => {
          const r = c.getBoundingClientRect();
          return r.right + window.scrollX >= x1 && r.left + window.scrollX <= x2 && r.bottom + window.scrollY >= y1 && r.top + window.scrollY <= y2;
        });
        act.current!.boxed(hit.map((c) => c.dataset.card!), start.base);
      }
    };
    const edge = () => {
      const dy = last.y < 100 ? -Math.ceil((100 - last.y) / 6) : last.y > window.innerHeight - 48 ? Math.ceil((last.y - window.innerHeight + 48) / 4) : 0;
      if (dy) {
        window.scrollBy(0, dy);
        update();
      }
      raf = requestAnimationFrame(edge);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      document.body.style.userSelect = '';
      start = null;
      mode = 'none';
      target = null;
      setDrag(null);
      setBox(null);
    };
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      // a finger scrolls the page: on a phone cards move from their menu
      if (e.button !== 0 || t.closest(CONTROL)) return;
      const id = t.closest<HTMLElement>('[data-card]')?.dataset.card ?? null;
      const more = e.ctrlKey || e.metaKey || e.shiftKey;
      start = { x: e.clientX + window.scrollX, y: e.clientY + window.scrollY, id, more, base: more ? act.current!.picked : [] };
      last = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerType === 'touch') return;
      last = { x: e.clientX, y: e.clientY };
      if (mode === 'none') {
        if (Math.hypot(last.x + window.scrollX - start.x, last.y + window.scrollY - start.y) < 5) return;
        document.body.style.userSelect = 'none';
        window.getSelection()?.removeAllRanges();
        mode = start.id ? 'card' : 'box';
        if (start.id) {
          ids = act.current!.idsFor(start.id);
          setDrag({ ids, target: null });
        }
        raf = requestAnimationFrame(edge);
      }
      update();
    };
    const up = () => {
      if (!start) return;
      const was = { start, mode, ids, target };
      stop();
      if (was.mode === 'card') act.current!.dropped(was.ids, was.target);
      else if (was.mode === 'none') {
        if (was.start.id) act.current!.click(was.start.id, was.start.more);
        else act.current!.blank();
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || mode === 'none') return;
      e.stopPropagation();
      stop();
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', esc, true);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', esc, true);
      cancelAnimationFrame(raf);
      document.body.style.userSelect = '';
    };
  }, []);

  // --- keys -------------------------------------------------------------------------------------------------------------
  const underMouse = () => {
    const col = document.querySelector<HTMLElement>('[data-col]:hover')?.dataset.col;
    return col && col !== TRASH ? col : (live.find((c) => mine.includes(c.id))?.col ?? shot.id);
  };
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  const onPaste = useRef<(e: ClipboardEvent) => void>(() => {});
  useEffect(() => {
    const busy = (t: EventTarget | null) => pending || !!form || !!dutchForm || !!moneyForm || !!(t as HTMLElement | null)?.closest?.('[role=dialog], [role=menu]');
    onPaste.current = (e) => {
      if (busy(e.target) || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      const text = e.clipboardData?.getData('text') ?? '';
      if (!text.trim()) return;
      e.preventDefault();
      add(parseLines(text, underMouse(), tiers));
    };
    onKey.current = (e) => {
      if (busy(e.target) || isTyping(e)) return;
      const k = e.key.toLowerCase();
      const run = (f: () => void) => {
        e.preventDefault();
        f();
      };
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === 'z') run(() => travel(!e.shiftKey));
        else if (k === 'y') run(() => travel(false));
        else if (k === 'a') run(() => setPicked(shown.map((c) => c.id)));
        else if (k === 'c' && mine.length && !window.getSelection()?.toString()) run(() => copy(mine));
        return;
      }
      if (e.altKey) return;
      if (k === 'escape') {
        if (help) return setHelp(false);
        if (mine.length) setPicked([]);
      } else if (k === '?') run(() => setHelp(!help));
      else if (k === '/') run(() => searchBox.current?.focus());
      else if (k === 'g') run(() => setByGame(!byGame));
      else if ((k === 'delete' || k === 'backspace') && mine.length) run(() => drop(mine));
      else if (k === 'c' && mine.length > 1) run(() => combine(mine[0]!, mine));
      else if (/^[1-9]$/.test(k) && mine.length && columns[Number(k) - 1]) run(() => move(mine, columns[Number(k) - 1]!.id));
      else if (k === 'enter') {
        const id = (document.activeElement as HTMLElement | null)?.dataset?.card ?? (mine.length === 1 ? mine[0] : undefined);
        if (id) run(() => open(id));
      }
    };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey.current(e);
    const paste = (e: ClipboardEvent) => onPaste.current(e);
    window.addEventListener('keydown', key);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('paste', paste);
    };
  }, []);

  // --- the plan ---------------------------------------------------------------------------------------------------------
  const drawn = useMemo(() => drawSetup(batch, outer.s), [batch, outer.s]);
  const crowded = new Set(drawn.even.full.flatMap((g) => g.legs.map((x) => x.leg.id)));

  const menuOf = (c: Card): MenuItem[] => {
    const ids = mine.includes(c.id) ? mine : [c.id];
    const many = ids.length > 1;
    return [
      ...(many ? [{ label: `Combine ${ids.length} cards`, icon: '⊕', onClick: () => combine(c.id, ids) }] : [{ label: 'Edit', icon: '✎', onClick: () => open(c.id) }]),
      ...(!many && c.parts.length ? [{ label: 'Split up', icon: '⊖', onClick: () => split(c.id) }] : []),
      ...columns.filter((x) => many || x.id !== colOf(c)).map((x) => ({ label: `To ${x.name}`, icon: '→', onClick: () => move(ids, x.id) })),
      ...(!many ? [{ label: 'Duplicate', icon: '⧉', onClick: () => commit(duplicateCard(state, tiers, c.id), `duplicated ${c.selection}`) }] : []),
      { label: 'Copy text', icon: '⎘', onClick: () => copy(ids) },
      { label: many ? `Delete ${ids.length} cards` : 'Delete', icon: '🗑', danger: true, onClick: () => drop(ids) },
    ];
  };

  const drawCard = (c: Card) =>
    editing === c.id ? (
      <CardEditor
        key={c.id}
        card={c}
        tint={state.board.tints[c.id] ?? 0}
        onPP={onPPs.has(c.id)}
        games={gameNames}
        sport={(g) => (isNba(g) ? known.sport : '')}
        write={(g) => writeGame(g, nba, batch.placedDate)}
        find={(sel) => gameOf(sel, live.filter((x) => x.id !== c.id))}
        onSave={(patch, tint) => saveEdit(c, patch, tint)}
        onCancel={() => setEditing(null)}
        onError={(m) => notify(m, 'error')}
      />
    ) : (
      <CardBox
        key={c.id}
        card={c}
        tint={state.board.tints[c.id] ?? 0}
        border={tiers.some((t) => t.id === c.col) ? tierBorder(tiers, c.col) : 'border-zinc-700'}
        picked={mine.includes(c.id)}
        dragged={!!drag?.ids.includes(c.id)}
        into={drag?.target?.into === c.id}
        crowded={crowded.has(c.id)}
        onPPs={onPPs.get(c.id) ?? 0}
        hideGame={byGame}
        askGame={() => open(c.id)}
        menu={menuOf(c)}
        onPoint={() => !mine.includes(c.id) && setPicked([])}
      />
    );

  // takes no room: a marker that moved the cards would move them away from under the pointer
  const marker = (
    <div className="relative -mb-1.5 h-0" data-testid="drop-mark">
      <div className="absolute inset-x-0 -top-1 h-1 rounded bg-emerald-500" />
    </div>
  );
  const listOf = (col: string, list: Card[]): ReactNode => {
    const t = drag?.target;
    const here = !!t && t.col === col && !t.into;
    if (!byGame)
      return (
        <>
          {list.map((c) => (
            <div key={c.id} className="contents">
              {here && t.before === c.id && marker}
              {drawCard(c)}
            </div>
          ))}
          {here && !list.some((c) => c.id === t.before) && marker}
        </>
      );
    const games = new Map<string, Card[]>();
    for (const c of list) {
      const g = c.game || 'No game yet';
      games.set(g, [...(games.get(g) ?? []), c]);
    }
    return (
      <>
        {[...games].sort((a, b) => b[1].length - a[1].length).map(([g, cs]) => (
          <div key={g} className="space-y-1.5" data-testid="board-game">
            <p className="px-1 pt-1 text-[11px] text-zinc-400">
              {g} <span className="tabular-nums text-zinc-600">{cs.length}</span>
            </p>
            {cs.map(drawCard)}
          </div>
        ))}
        {here && marker}
      </>
    );
  };

  return (
    <div ref={root} className="space-y-3" data-testid="board">
      <Plan batch={batch} drawn={drawn} scheme={scheme} made={made} showPPs={showPPs} clearPPs={clearPPs} toMulling={(ids) => !locked(ids) && commit(moveCards(state, tiers, ids, MAYBE), `${plural(ids.length, 'shot')} to ${MULLING}`)} />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input
          ref={searchBox}
          className="field w-48"
          placeholder="Search picks ( / )"
          aria-label="Search the board"
          value={search}
          onChange={(e) => setSearch(e.target.value, 'typing:board-search')}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            setSearch('', 'typing:board-search');
            e.currentTarget.blur();
          }}
        />
        <label className="flex items-center gap-1.5 text-zinc-300">
          <input type="checkbox" checked={byGame} onChange={(e) => setByGame(e.target.checked)} />
          Group by game
        </label>
        {findable.length > 0 && (
          <button className="chip" onClick={fillGames} title={findable.map((f) => `${live.find((c) => c.id === f.id)!.selection}: ${f.game}`).join('\n')}>
            Fill in {plural(findable.length, 'game')}
          </button>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn px-2 py-1 text-xs" onClick={() => setPending(true)} title="Put picks of your logged bets on the board, settled ones too">
            From the bet log…
          </button>
          <button className="btn px-2 py-1 text-xs" disabled={!steps.past.length} onClick={() => travel(true)} title={steps.past.length ? `Undo: ${steps.past.at(-1)!.label} (Ctrl+Z)` : 'Nothing to undo'}>
            ↶ Undo
          </button>
          <button className="btn px-2 py-1 text-xs" disabled={!steps.future.length} onClick={() => travel(false)} title={steps.future.length ? `Redo: ${steps.future.at(-1)!.label} (Ctrl+Y)` : 'Nothing to redo'}>
            ↷ Redo
          </button>
          <span data-col={TRASH} className={`rounded-md ${drag?.target?.col === TRASH ? 'ring-2 ring-red-400' : ''}`}>
            <button className="btn px-2 py-1 text-xs" aria-expanded={trashOpen} onClick={() => setTrashOpen(!trashOpen)}>
              🗑 Trash{trash.length ? ` · ${trash.length}` : ''}
            </button>
          </span>
          <button className="btn px-2 py-1 text-xs" aria-expanded={help} aria-label="Board keys" onClick={() => setHelp(!help)}>
            ?
          </button>
        </span>
      </div>

      {help && (
        <dl className="card grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 p-3 text-xs text-zinc-300 md:grid-cols-[auto_1fr_auto_1fr]" data-testid="board-keys">
          {KEYS.map(([k, what]) => (
            <div key={k} className="contents">
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      )}

      {trashOpen && (
        <div className="card space-y-1 p-3 text-sm" data-testid="board-trash">
          {!trash.length && <p className="text-xs text-zinc-500">The trash is empty.</p>}
          {trash.map((c) => (
            <div key={c.id} className="flex items-center gap-2 text-zinc-300">
              <span className="min-w-0 [overflow-wrap:anywhere]">{c.selection}</span>
              {c.odds > 1 && <span className="tabular-nums text-zinc-500">{odds2(c.odds)}</span>}
              <button className="chip text-xs" aria-label={`Put back ${c.selection}`} onClick={() => commit(restoreCard(state, tiers, c.id), `put back ${c.selection}`)}>
                Put back
              </button>
            </div>
          ))}
          {trash.length > 0 && (
            <button className="text-xs text-red-300 hover:underline" onClick={() => commit({ ...state, board: { ...state.board, parked: state.board.parked.filter((p) => p.pile !== TRASH) } }, 'emptied the trash')}>
              Empty the trash
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-stretch gap-3">
        {columns.map((col, i) => {
          const list = shown.filter((c) => colOf(c) === col.id);
          const all = live.filter((c) => colOf(c) === col.id);
          const over = drag?.target?.col === col.id;
          const tier = tiers.some((t) => t.id === col.id);
          const frame = `rounded-xl border bg-zinc-900/60 ${over ? 'border-emerald-600' : 'border-zinc-800'}`;
          if (folded.includes(col.id))
            return (
              <section key={col.id} data-col={col.id} data-testid="board-col" aria-label={col.name} className={`${frame} flex w-11 shrink-0 flex-col items-center py-2`}>
                <button className="flex flex-col items-center gap-2 text-sm text-zinc-300 hover:text-white" title={`Open ${col.name}`} aria-expanded={false} onClick={() => setFolded(folded.filter((x) => x !== col.id))}>
                  <span>▸</span>
                  <span className="tabular-nums text-zinc-500">{all.length}</span>
                  <span className="[writing-mode:vertical-rl]">{col.name}</span>
                </button>
              </section>
            );
          return (
            <section key={col.id} data-col={col.id} data-testid="board-col" aria-label={col.name} className={`${frame} flex min-h-[55vh] min-w-0 flex-[1_1_13rem] flex-col gap-1.5 p-2`}>
              <header className="flex items-center gap-2 px-1 text-sm">
                <button className="text-zinc-500 hover:text-white" aria-label={`Fold ${col.name}`} aria-expanded onClick={() => setFolded([...folded, col.id])}>
                  ▾
                </button>
                <h3 className="font-semibold text-zinc-100">{col.name}</h3>
                <span className="tabular-nums text-zinc-500" data-testid="col-count">
                  {all.length}
                </span>
                <span className="ml-auto text-[11px] text-zinc-600" title={`Picked cards go here with ${i + 1}`}>
                  {tier ? '' : 'does not count'}
                </span>
              </header>
              {col.id === SMALL && (
                <SmallTools
                  line={state.board.line}
                  setLine={(line) => commit({ ...state, board: { ...state.board, line } }, `small picks under ${line}`)}
                  count={all.filter((c) => c.odds > 1).length}
                  pair={() => pair(false)}
                  shuffle={canShuffle ? () => pair(true) : null}
                />
              )}
              {listOf(col.id, list)}
              {!list.length && !drag && (
                <p className="px-1 py-2 text-xs text-zinc-600">{all.length ? 'Nothing here matches the search.' : col.id === SMALL ? `Picks under ${odds2(state.board.line)} wait here to be combined.` : col.id === MAYBE ? 'Picks you are not sure about yet.' : `No ${col.name}s yet.`}</p>
              )}
              <Composer
                name={col.name}
                open={adding === col.id}
                setOpen={(on) => setAdding((was) => (on ? col.id : was === col.id ? null : was))}
                onAdd={(text) => add([parseTyped(text, col.id)])}
                onLines={(text) => add(parseLines(text, col.id, tiers))}
              />
            </section>
          );
        })}
      </div>

      {mine.length > 0 && !drag && (
        <div className="fixed bottom-4 left-1/2 z-30 flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs shadow-xl" role="toolbar" aria-label="Picked cards" data-testid="board-bar">
          <b className="text-zinc-100">{mine.length} picked</b>
          {mine.length > 1 && (
            <button className="chip" onClick={() => combine(mine[0]!, mine)}>
              Combine{mine.every((id) => cards.find((c) => c.id === id)!.odds > 1) ? ` (${odds2(mine.reduce((p, id) => p * cards.find((c) => c.id === id)!.odds, 1))})` : ''}
            </button>
          )}
          {columns.map((c, i) => (
            <button key={c.id} className="chip" onClick={() => move(mine, c.id)} title={`Key ${i + 1}`}>
              → {c.name}
            </button>
          ))}
          <Tints value={0} onPick={(t) => paint(mine, t)} />
          <button className="chip" onClick={() => copy(mine)}>
            Copy
          </button>
          <button className="chip text-red-300" onClick={() => drop(mine)}>
            Delete
          </button>
          <button className="px-1 text-zinc-400 hover:text-white" aria-label="Let go of the picked cards" onClick={() => setPicked([])}>
            ✕
          </button>
        </div>
      )}
      {drag && (
        <div ref={ghost} className="pointer-events-none fixed left-0 top-0 z-50 max-w-64 rounded-md border border-emerald-500 bg-zinc-900 px-2 py-1 text-sm text-zinc-100 shadow-xl" data-testid="drag-ghost">
          {drag.ids.length === 1 ? cards.find((c) => c.id === drag.ids[0])?.selection : `${drag.ids.length} cards`}
          {drag.target?.into && <span className="block text-xs text-emerald-300">Combine at {odds2([...drag.ids, drag.target.into].reduce((p, id) => p * cards.find((c) => c.id === id)!.odds, 1))}</span>}
        </div>
      )}
      {box && <div className="pointer-events-none fixed z-40 border border-emerald-500 bg-emerald-500/10" style={box} />}
      {/* out of the board, whose own mouse would take a press beside the window as one on the board */}
      {pending && createPortal(<FromPending day={batch.placedDate} picksOf={picksOf} line={state.board.line} onAdd={addPending} onClose={() => setPending(false)} />, document.body)}
    </div>
  );
}

function Tints({ value, onPick }: { value: number; onPick(t: number): void }) {
  return (
    <span className="flex items-center gap-1" role="group" aria-label="Colour">
      {TINTS.map((t, i) => (
        <button key={t.name} type="button" title={t.name} aria-label={`Colour ${t.name}`} aria-pressed={value === i + 1} className={`h-4 w-4 rounded-full ${t.bar} ${value === i + 1 ? 'ring-2 ring-white ring-offset-1 ring-offset-zinc-900' : ''}`} onClick={() => onPick(i + 1)} />
      ))}
      <button type="button" title="No colour" aria-label="No colour" className="grid h-4 w-4 place-items-center rounded-full border border-zinc-600 text-[10px] text-zinc-400" onClick={() => onPick(0)}>
        ✕
      </button>
    </span>
  );
}

function CardBox({ card: c, tint, border, picked, dragged, into, crowded, onPPs, hideGame, askGame, menu, onPoint }: { card: Card; tint: number; border: string; picked: boolean; dragged: boolean; into: boolean; crowded: boolean; onPPs: number; hideGame: boolean; askGame(): void; menu: MenuItem[]; onPoint(): void }) {
  const parts = c.parts;
  return (
    <div
      data-card={c.id}
      data-menu-row
      data-testid="board-card"
      data-picked={picked || undefined}
      tabIndex={0}
      aria-label={cardText(c)}
      className={`group relative cursor-grab select-none rounded-md border border-l-[3px] bg-zinc-950 py-1.5 pl-2.5 pr-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${border} ${picked ? 'ring-2 ring-emerald-500' : ''} ${into ? 'bg-emerald-950 ring-2 ring-emerald-400' : ''} ${dragged ? 'opacity-40' : ''}`}
    >
      {tint > 0 && <span className={`absolute inset-y-1 left-0.5 w-1 rounded ${TINTS[tint - 1]?.bar}`} aria-hidden />}
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-zinc-100 [overflow-wrap:anywhere]">
          {parts.length
            ? parts.map((x, i) => (
                <span key={i} className="block">
                  {x.selection} <span className="text-xs tabular-nums text-zinc-500">{odds2(x.odds)}</span>
                </span>
              ))
            : c.selection}
        </span>
        {c.odds > 1 ? <b className="tabular-nums text-zinc-100">{odds2(c.odds)}</b> : <span className="text-xs text-amber-300" title="It counts once it has its odds">odds?</span>}
        <RowMenu label={`More for ${c.selection}`} items={menu} onPoint={onPoint} />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-zinc-500">
        {!hideGame &&
          (parts.length ? (
            <span>{parts.map((x) => x.game || 'no game').join(' + ')}</span>
          ) : c.game ? (
            <span>{c.game}</span>
          ) : (
            <button type="button" className="text-zinc-400 underline decoration-dotted hover:text-white" title="Two picks from one game never share a PP: say which game this is" onClick={askGame}>
              game?
            </button>
          ))}
        {crowded && <span className="font-semibold text-red-300" title="Too many picks from this game for this number of PPs">game too full</span>}
        {onPPs > 0 && <span className="text-sky-300">on {plural(onPPs, 'PP')}</span>}
        {c.result !== 'pending' && <span className={`font-semibold capitalize ${c.result === 'won' ? 'text-emerald-300' : c.result === 'lost' ? 'text-red-300' : 'text-zinc-300'}`}>{c.result}</span>}
      </div>
      {c.note && <p className="text-xs italic text-zinc-400 [overflow-wrap:anywhere]">{c.note}</p>}
    </div>
  );
}

function Composer({ name, open, setOpen, onAdd, onLines }: { name: string; open: boolean; setOpen(on: boolean): void; onAdd(text: string): void; onLines(text: string): void }) {
  const [text, setText] = useState('');
  if (!open)
    return (
      <button className="rounded-md px-2 py-1.5 text-left text-sm text-zinc-400 hover:bg-zinc-800 hover:text-white" aria-label={`Add a pick to ${name}`} onClick={() => setOpen(true)}>
        + Add a pick
      </button>
    );
  const add = () => {
    if (text.trim()) onAdd(text);
    setText('');
  };
  return (
    <input
      autoFocus
      className="field text-sm"
      aria-label={`New pick in ${name}`}
      placeholder="Davion 8 ass -136"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onPaste={(e) => {
        const all = e.clipboardData.getData('text');
        if (!/\n/.test(all.trim())) return;
        e.preventDefault();
        onLines(all);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          add();
        } else if (e.key === 'Escape') {
          setText('');
          setOpen(false);
        }
      }}
      onBlur={() => {
        add();
        setOpen(false);
      }}
    />
  );
}

function SmallTools({ line, setLine, count, pair, shuffle }: { line: number; setLine(n: number): void; count: number; pair(): void; shuffle: (() => void) | null }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => {
    const n = parseNumber(text ?? '');
    if (n != null && n >= 1 && n <= 100) setLine(n);
    setText(null);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-zinc-400">
      <label className="flex items-center gap-1">
        under
        <input className="field w-14 px-1.5 py-0.5 text-xs" inputMode="decimal" aria-label="Small picks are under" value={text ?? odds2(line)} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
      {count > 1 && (
        <button className="chip" onClick={pair} title="Puts them together at random, never two from one game">
          Pair them for me
        </button>
      )}
      {shuffle && (
        <button className="chip" onClick={shuffle} title="Other pairs from the same picks">
          Shuffle
        </button>
      )}
    </div>
  );
}

/** A card being changed. Enter or a click elsewhere saves, Esc does not. */
function CardEditor({ card, tint: tintNow, onPP, games, sport, write, find, onSave, onCancel, onError }: { card: Card; tint: number; onPP: boolean; games(q: string): string[]; sport(game: string): string; write(game: string): string; find(selection: string): string; onSave(patch: Partial<Card> | null, tint: number): void; onCancel(): void; onError(m: string): void }) {
  const combo = card.parts.length > 0;
  const text = (o: number) => (o > 1 ? String(o) : '');
  const [rows, setRows] = useState(() => (combo ? card.parts : [card]).map((x) => ({ selection: x.selection, odds: text(x.odds), game: x.game })));
  const [price, setPrice] = useState(() => (combo && Math.abs(card.odds - partsOdds(card.parts)) > 0.004 ? text(card.odds) : ''));
  const [note, setNote] = useState(card.note);
  const [tint, setTint] = useState(tintNow);
  const box = useRef<HTMLFormElement>(null);
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const done = (stay: boolean) => {
    const fail = (m: string) => {
      onError(m);
      if (!stay) onCancel();
    };
    const read = rows.map((r) => {
      const typed = parseCard(r.selection);
      const box = r.odds.trim();
      return { selection: box ? r.selection.trim() : typed.selection, odds: box ? (oddsFromText(box) ?? NaN) : typed.odds, game: write(r.game) };
    });
    if (read.some((r) => !r.selection)) return fail('A pick needs its text: not changed');
    if (read.some((r) => Number.isNaN(r.odds))) return fail('Those odds do not read: not changed');
    if ((combo || onPP) && read.some((r) => !(r.odds > 1))) return fail(combo ? 'Every part needs its odds: not changed' : 'It is on PPs, so it needs its odds: not changed');
    const own = price.trim() ? oddsFromText(price) : null;
    if (price.trim() && own == null) return fail('That price does not read: not changed');
    const same = rows.every((r, i) => {
      const was = combo ? card.parts[i]! : card;
      return read[i]!.selection === was.selection && read[i]!.odds === was.odds && read[i]!.game === was.game;
    });
    const patch: Partial<Card> = { note: note.trim().slice(0, 300) };
    if (combo) {
      const parts = card.parts.map((x, i) => ({ ...x, ...read[i]!, sport: sport(read[i]!.game) || x.sport }));
      Object.assign(patch, same ? {} : comboFields(parts), { odds: own ?? partsOdds(parts) });
    } else if (!same) {
      const r = read[0]!;
      // another player and no game typed: look again
      const game = r.selection !== card.selection && r.game === card.game ? find(r.selection) : r.game;
      Object.assign(patch, r, { game, sport: sport(game) || card.sport });
    }
    onSave(patch, tint);
  };
  const latest = useRef(done);
  useEffect(() => {
    latest.current = done;
  });
  useEffect(() => {
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && latest.current(false);
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);

  return (
    <form
      ref={box}
      className="space-y-1.5 rounded-md border border-emerald-600 bg-zinc-950 p-2 text-sm"
      aria-label={`Edit ${card.selection}`}
      data-testid="card-editor"
      onSubmit={(e) => {
        e.preventDefault();
        done(true);
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-1.5">
          <input autoFocus={i === 0} className="field" aria-label={combo ? `Pick ${i + 1}` : 'Pick'} value={r.selection} onChange={(e) => set(i, { selection: e.target.value })} />
          <OddsInput aria-label={combo ? `Odds ${i + 1}` : 'Odds'} placeholder="odds" value={r.odds} onChange={(v) => set(i, { odds: v })} />
          <div className="col-span-2">
            <Autocomplete aria-label={combo ? `Game ${i + 1}` : 'Game'} placeholder="Game" value={r.game} onChange={(v) => set(i, { game: v })} getSuggestions={games} />
          </div>
        </div>
      ))}
      {combo && (
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Book&apos;s price
          <span className="w-20">
            <OddsInput aria-label="Book's price" placeholder={odds2(rows.reduce((p, r) => p * (oddsFromText(r.odds) ?? 1), 1))} value={price} onChange={setPrice} />
          </span>
        </label>
      )}
      <input className="field" aria-label="Note" placeholder="Note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      <div className="flex items-center gap-2">
        <Tints value={tint} onPick={setTint} />
        <button type="submit" className="btn btn-primary ml-auto px-2 py-1 text-xs">
          Save
        </button>
      </div>
    </form>
  );
}

/** The plan on top: his numbers, whether the picks make even PPs with them, and the setups that do. */
function Plan({ batch, drawn: d, scheme, made, showPPs, clearPPs, toMulling }: { batch: PPBatch; drawn: Drawn; scheme: BatchScheme; made(p: Partial<BatchInput>, used: PPScheme): void; showPPs(): void; clearPPs(): void; toMulling(ids: string[]): unknown }) {
  const { notify } = useApp();
  const { s } = scheme;
  const shot = batch.tiers.at(-1)!;
  const shots = batch.legs.filter((l) => l.tier === shot.id).length;
  const levels = majorLevels(batch.tiers);
  const drawnScheme = useMemo(() => ({ ...effectiveScheme(batch, s), seed: d.seed }), [batch, s, d.seed]);
  const gen = useMemo(() => generate(batch, drawnScheme), [batch, drawnScheme]);
  const pv = useMemo(() => preview(batch, drawnScheme, gen), [batch, drawnScheme, gen]);
  const { setups, looking } = useSetups(batch, s);
  const set = <K extends keyof PPScheme>(k: K, v: PPScheme[K]) => scheme.setS((x) => ({ ...x, [k]: v }));
  const setNo = shots === 0;
  const paid = pv.over > 0 || s.count > mostPaid(batch);
  const ready = d.ok && !paid && gen.tickets.length > 0;
  const now = (x: Setup) => x.count === s.count && x.per === d.per && !x.drop.length && x.min == null && d.ok;

  const problems: string[] = [];
  if (!setNo) {
    if (d.even.shots) problems.push(`${plural(shots, shot.name)} do not split evenly over ${s.count} PPs with ${d.per} on each.`);
    for (const m of d.even.majors) problems.push(`${plural(m.major.split.shots, m.major.tier.name)} do not split evenly over ${s.count} PPs with ${m.major.per} on each.`);
    for (const g of d.even.full) problems.push(fullGameText(g, s.count));
    if (d.even.ok && !gen.tickets.length) problems.push('The numbers add up, but no draw keeps every game apart: use picks from more games.');
    if (d.underMin > 0) problems.push(`${d.underMin} of ${s.count} PPs come out under your minimum of ${s.bandMin} (the lowest at ${odds2(d.low)}).`);
    if (d.even.ok && gen.tickets.length > 0 && !d.underMin && gen.dropped > 0) problems.push(`${plural(gen.dropped, 'PP')} would be the same as another.`);
    if (d.ok && paid) problems.push(pv.over > 0 ? `It costs ${formatMoney(pv.over, batch.money)} more than your ceiling: the Build tab has ways to fit it.` : 'The bonus and what you add do not pay for this many PPs: see the Build tab.');
  }
  const use = (x: Setup) => {
    scheme.setS((y) => ({ ...y, count: x.count, shotsPerPPAuto: false, shotsPerPP: x.per, seed: x.seed, ...(x.min != null ? { bandMin: x.min } : {}) }));
    if (x.drop.length) toMulling(x.drop);
  };
  const go = () => {
    const repeats = gen.shotRepeats ? shotPairRepeats({ legs: batch.legs, tiers: batch.tiers, tickets: gen.tickets }) : [];
    if (repeats.length && !window.confirm(`Together on more than one PP: ${repeatText(repeats)}.\n\nMake the PPs anyway?`)) return;
    if (batch.tickets.length && !window.confirm(`Replace the ${batch.tickets.length} PPs of this batch with ${gen.tickets.length} new ones?`)) return;
    const used = { ...s, seed: d.seed };
    made(generatedPatch(gen, pv, isMixed(batch), used), used);
    notify(`${gen.tickets.length} PPs made: tick them as you place them`);
  };

  return (
    <div className="card space-y-2 p-3" data-testid="board-plan">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="w-24"><Num label="Number of PPs" value={s.count} onChange={(v) => set('count', Math.max(0, Math.round(v)))} /></div>
          <div className="w-24"><Num label="Minimum odds" value={s.bandMin} onChange={(v) => set('bandMin', v)} /></div>
          <div className="w-24"><Num label="Target odds" value={s.target} onChange={(v) => set('target', v)} /></div>
          {Array.from({ length: levels }, (_, i) => (
            <div key={i} className="w-28">
              <Num label={`${batch.tiers[i + 1]!.name}s per PP`} value={s.majorsPerPP[i] ?? 1} onChange={(v) => set('majorsPerPP', s.majorsPerPP.map((x, j) => (j === i ? Math.max(0, Math.round(v)) : x)))} />
            </div>
          ))}
          {batch.tiers.length >= 3 && <div className="w-36"><ShotsPerPP batch={batch} scheme={scheme} /></div>}
        </div>
        <span className="ml-auto flex items-center gap-2">
          {batch.tickets.length > 0 && (
            <>
              <button className="btn text-xs" onClick={showPPs}>
                See the {batch.tickets.length} PPs
              </button>
              <button className="btn text-xs text-red-300" onClick={clearPPs}>
                Clear them
              </button>
            </>
          )}
          <button className="btn btn-primary" disabled={!ready} onClick={go}>
            {ready ? `Make ${gen.tickets.length} PPs` : 'Make the PPs'}
          </button>
        </span>
      </div>
      <div className="text-sm" role="status" data-testid="plan-says" data-ok={d.ok || undefined}>
        {setNo ? (
          <p className="text-zinc-400">
            Add picks with odds to {shot.name} and this says whether they make even PPs. {formatShortDate(batch.placedDate)}&apos;s games are filled in when I know them.
          </p>
        ) : problems.length ? (
          problems.map((p) => (
            <p key={p} className="text-amber-200">
              {p}
            </p>
          ))
        ) : (
          <p className="text-emerald-300">
            ✓ {s.count} PPs work: {d.per} {shot.name}s on each, every {shot.name} on {d.each}, odds {odds2(d.low)} to {odds2(d.high)}
            {pv.stakes.length > 0 && <span className="text-zinc-400"> · costs {formatMoney(pv.totalStake, batch.money)}</span>}
            {d.repeats > 0 && <span className="text-amber-200"> · {plural(d.repeats, 'pair')} of shots together more than once</span>}
          </p>
        )}
      </div>
      {!setNo && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400" data-testid="setups">
          {looking ? 'Looking for setups that work…' : setups.some((x) => !now(x)) ? 'These work:' : d.ok ? null : 'No setup works with these picks yet: add more, from other games.'}
          {!looking &&
            setups
              .filter((x) => !now(x))
              .map((x) => (
                <button key={`${x.count}-${x.per}-${x.min}-${x.drop.length}`} className="chip text-left" data-testid="setup" onClick={() => use(x)} title={x.drop.length ? `To ${MULLING} (the lowest cards of the fullest games): ${x.drop.map((id) => batch.legs.find((l) => l.id === id)?.selection).join(', ')}` : undefined}>
                  <b>{x.count} PPs</b> × {x.per} shots, odds {odds2(x.low)}–{odds2(x.high)}
                  {x.min != null && <span className="text-amber-200"> · minimum {x.min}</span>}
                  {x.drop.length > 0 && <span className="text-amber-200"> · {plural(x.drop.length, 'shot')} to {MULLING}</span>}
                </button>
              ))}
        </div>
      )}
    </div>
  );
}

/** The setups that work, looked for a few milliseconds at a time after the last change, so typing never waits for it. */
function useSetups(batch: PPBatch, s: PPScheme): { setups: Setup[]; looking: boolean } {
  const key = JSON.stringify([batch.tiers.map((t) => t.id), batch.legs.map((l) => [l.id, l.tier, l.odds, gameKeys(l)]), s.count, s.bandMin, s.target, s.majorsPerPP, s.avoidPairs]);
  const [found, setFound] = useState<{ key: string; setups: Setup[] }>({ key: '', setups: [] });
  const input = useRef({ batch, s });
  useEffect(() => {
    input.current = { batch, s };
  });
  useEffect(() => {
    const it = searchSetups({ legs: input.current.batch.legs, tiers: input.current.batch.tiers }, input.current.s);
    let timer: ReturnType<typeof setTimeout>;
    const slice = () => {
      const end = performance.now() + 10;
      while (performance.now() < end) {
        const r = it.next();
        if (r.done) return setFound({ key, setups: r.value });
      }
      timer = setTimeout(slice, 0);
    };
    timer = setTimeout(slice, 250);
    return () => clearTimeout(timer);
  }, [key]);
  return found.key === key ? { setups: found.setups, looking: false } : { setups: [], looking: true };
}
