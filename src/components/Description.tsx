'use client';

// BT-47 / BT-52: a bet's notes, Pre / Live / Post (as on calendarkit's Slate), seen from the Bets table. Every bet
// cell has a small mark: ¶ and three dots, one per slot, lit when it holds text (dim when the row has none yet, to add
// one). Notes never show on hover: a click on it, or D on the selected row, opens them under the row on its last filled
// slot (Pre when empty), the three slots one click apart. A note's web addresses are links; a click on its text edits it. A click away
// saves, Esc discards. The "Descriptions" switch opens every row that has one.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { betLabel } from '@/lib/dutch';
import { descriptionChanges, filledSlots, isDescriptionOpen, linkParts, nextSlot, notesOf, rowHasDescription, SLOT_FIELD, SLOT_LABEL, SLOTS, startSlot, type Slot, type Texts } from '@/lib/descriptions';
import { dutchTexts } from '@/lib/dutchNotes';
import { toggleKey } from '@/lib/selection';
import { useView } from './useView';
import { AngleLines } from './AngleLines';
import type { Bet } from '@/lib/types';
import { pictureUrl, useApp } from './AppProvider';
import { pictureCount, picturesIn, type PictureCounts } from '@/lib/pictures';
import { KEEP_NOTES, PictureStrip, pictureInput } from './Pictures';

const SWITCH_KEY = 'bettracker.descriptions';
const listeners = new Set<() => void>();

/** The "Descriptions" switch: off by default, remembered in this browser. */
export function useDescriptionsSwitch(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => localStorage.getItem(SWITCH_KEY) === 'on',
    () => false,
  );
  return [
    on,
    (v) => {
      localStorage.setItem(SWITCH_KEY, v ? 'on' : 'off');
      listeners.forEach((l) => l());
    },
  ];
}

/** What the table needs to show descriptions: which rows are open, and how to open or close one. */
export interface DescriptionControl {
  /** `byHand`: opened by hand only, never by the switch (a dutch split or a chain's bet: its row opens with the switch). */
  isOpen(key: string, bets: Partial<Texts>[], byHand?: boolean): boolean;
  toggle(key: string, bets: Partial<Texts>[]): void;
  /** Closes a row; `byHand` false = a click away while the switch keeps it open (nothing to close). */
  close(key: string, bets: Partial<Texts>[]): void;
  switchOn: boolean;
}

const NONE: string[] = [];

/** The table's description control with its switch: the rows opened or closed by hand, over what the switch opens. */
export function useDescriptionControl(): { desc: DescriptionControl; setSwitch(on: boolean): void } {
  const [switchOn, setSwitchRaw] = useDescriptionsSwitch();
  // BT-163: Back shows them as they were; opening one is no step of its own
  const [flippedKeys, setKeys] = useView<string[]>('descriptions', NONE);
  const flipped = useMemo<ReadonlySet<string>>(() => new Set(flippedKeys), [flippedKeys]);
  const setFlipped = useCallback((fn: (f: ReadonlySet<string>) => ReadonlySet<string>) => setKeys((k) => [...fn(new Set(k))], 'quiet'), [setKeys]);
  const desc = useMemo<DescriptionControl>(
    () => ({
      switchOn,
      isOpen: (k, bets, byHand) => isDescriptionOpen(k, !byHand && rowHasDescription(bets), switchOn, flipped),
      toggle: (k) => setFlipped((f) => toggleKey(f, k)),
      close: (k, bets) =>
        setFlipped((f) => {
          const n = new Set(f);
          if (switchOn && rowHasDescription(bets)) n.add(k);
          else n.delete(k);
          return n;
        }),
    }),
    [switchOn, flipped, setFlipped],
  );
  return {
    desc,
    setSwitch(on) {
      setFlipped(() => new Set());
      setSwitchRaw(on);
    },
  };
}

const nameOf = (b: Bet) => b.betText || betLabel(b);

/** The note mark in the bet cell. On every row: dim when it has no note yet. Nothing shows on hover: a click opens the notes. */
/** BT-73: `own` on a dutch row: its dots light for the dutch's own notes (each split has its own mark). */
export function DescriptionMark({ rowKey, bets, control, byHand = false, own }: { rowKey: string; bets: Bet[]; control: DescriptionControl; byHand?: boolean; own?: Texts }) {
  const all: Partial<Texts>[] = own ? [own, ...bets] : bets;
  const has = rowHasDescription(all);
  const filled = filledSlots(own ? [own] : bets);
  const open = control.isOpen(rowKey, all, byHand);
  // BT-111: a row with pictures says so on its mark
  const pics = pictureCount(bets);
  const state = SLOTS.map((s) => `${SLOT_LABEL[s]} ${filled.includes(s) ? '✓' : '-'}`).join(' · ') + (pics ? ` · ${pics} ${pics === 1 ? 'picture' : 'pictures'}` : '');
  return (
    <>
      <button
        type="button"
        className={`ml-1.5 inline-flex items-center gap-px rounded px-0.5 align-[1px] text-[11px] leading-4 ${open ? 'bg-sky-500/25 text-sky-200' : has ? 'text-sky-300/80 hover:bg-sky-500/20 hover:text-sky-200' : 'text-zinc-600 hover:bg-zinc-800 hover:text-zinc-300'}`}
        title={open ? `Close the notes · ${state}` : has ? `Open the notes under the row · ${state}` : 'Add a note: Pre, Live or Post'}
        aria-label={open ? 'Close description' : has ? 'Open description' : 'Add description'}
        aria-expanded={open}
        data-testid="desc-mark"
        data-desc-mark={rowKey}
        data-filled={filled.join(',') || undefined}
        data-pictures={pics || undefined}
        onClick={(e) => {
          e.stopPropagation();
          control.toggle(rowKey, all);
        }}
      >
        <span aria-hidden className="before:content-['¶']" />
        <span className="ml-px inline-flex gap-[2px]" aria-hidden>
          {SLOTS.map((s) => (
            <span key={s} className={`inline-block h-[4px] w-[4px] rounded-full ${filled.includes(s) ? 'bg-sky-300' : 'bg-zinc-700'}`} data-testid="desc-dot" data-slot={s} data-lit={filled.includes(s) || undefined} />
          ))}
        </span>
        {pics > 0 && (
          <svg aria-hidden viewBox="0 0 10 8" className="ml-0.5 h-[8px] w-[10px]" data-testid="desc-pictures">
            <rect x="0.5" y="0.5" width="9" height="7" rx="1" fill="none" stroke="currentColor" />
            <path d="M1.5 6.5 4 4l1.5 1.5L7 3.5l1.5 3z" fill="currentColor" />
          </svg>
        )}
      </button>
    </>
  );
}

/** A note's text with its web addresses as links (new tab). */
function NoteText({ text }: { text: string }) {
  return (
    <>
      {linkParts(text).map((p, i) =>
        p.url ? (
          <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline decoration-sky-300/40 underline-offset-2 hover:text-sky-200" onClick={(e) => e.stopPropagation()} data-testid="note-link">
            {p.text}
          </a>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

const PLACEHOLDER: Record<Slot, string> = { pre: 'Why this bet', live: 'During the game', post: 'What happened' };

/**
 * The opened notes: one full-width line under the row (between rows, so no column moves). Like a Slate card's note:
 * one text per bet for the slot on show, the slot's label in the corner with the three slots one click apart (and ⇄
 * to the next). A note with text shows it, links clickable; a click on it (or an empty slot) edits it. A click away
 * saves (and closes, unless the switch keeps it open); Esc closes without saving; closing it with its mark or D saves.
 */
/** BT-73: the id a dutch's own notes go by among the drafts (never a bet id). */
const DUTCH = '\u0000dutch';
interface Item extends Texts {
  id: string;
  name: string;
  pictures?: PictureCounts;
}

/** BT-73: `dutch`: the row is a dutch (or, `kind: 'rollover'`, a rollover or ladder): its own notes come first, headed by its name, then each split's (each bet's). */
export function DescriptionRow({ rowKey, bets, cols, control, dutch }: { rowKey: string; bets: Bet[]; cols: number; control: DescriptionControl; dutch?: { id: string; name: string; kind?: 'dutch' | 'rollover' } }) {
  const { update, undoGroup, dutchNotes, saveDutchNote, pictures, loadPictures, addPictures, removePicture } = useApp();
  // BT-111: the pictures of the row's bets come now, when it opens (never with the table)
  const picKey = bets.map((b) => `${b.id}:${pictureCount([b])}`).join(',');
  useEffect(() => {
    loadPictures(bets.map((b) => b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- picKey is the bets' ids and picture counts
  }, [picKey, loadPictures]);
  const own = dutch ? dutchTexts(dutchNotes[dutch.id]) : null;
  const items: Item[] = [...(dutch && own ? [{ id: DUTCH, name: dutch.name, ...own }] : []), ...bets.map((b) => ({ id: b.id, name: nameOf(b), ...notesOf(b), pictures: b.pictures }))];
  const [drafts, setDrafts] = useState<Record<string, Texts>>(() => Object.fromEntries(items.map((b) => [b.id, notesOf(b)])));
  const [slot, setSlot] = useState<Slot>(() => startSlot(items));
  // the bet whose note is being typed in (a filled note shows as text until clicked)
  const [editing, setEditing] = useState<string | null>(null);
  const tr = useRef<HTMLTableRowElement>(null);
  const discard = useRef(false);
  const state = useRef({ drafts, bets: items });
  useEffect(() => {
    state.current = { drafts, bets: items };
  });
  const save = () => {
    const changes = descriptionChanges(state.current.bets, state.current.drafts);
    if (!changes.length) return;
    void undoGroup(changes.length === 1 ? 'Notes edited' : `Notes edited (${changes.length})`, rowKey, () => Promise.all(changes.map((c) => (c.id === DUTCH ? saveDutchNote(dutch!.id, c.patch, dutch!.kind) : update(c.id, c.patch, {}).catch(() => undefined)))));
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  // closed by its mark or D (or the switch): what was typed is kept
  useEffect(
    () => () => {
      if (!discard.current) saveRef.current();
    },
    [],
  );
  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (tr.current?.contains(t) || t.closest(`[data-desc-mark="${CSS.escape(rowKey)}"]`) || t.closest(`[${KEEP_NOTES}]`)) return;
      saveRef.current();
      // saved: what is typed now is the new starting point
      setDrafts(Object.fromEntries(state.current.bets.map((b) => [b.id, state.current.drafts[b.id] ?? notesOf(b)])));
      setEditing(null);
      if (!control.switchOn) {
        discard.current = true; // already saved
        control.close(rowKey, state.current.bets);
      }
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [rowKey, control]);

  const field = SLOT_FIELD[slot];
  const set = (id: string, v: string) => setDrafts((d) => ({ ...d, [id]: { ...d[id]!, [field]: v } }));
  const filled = SLOTS.filter((s) => items.some((b) => (drafts[b.id]?.[SLOT_FIELD[s]] ?? '').trim() || (b.pictures?.[s] ?? 0) > 0));
  const many = items.length > 1;
  const label = (b: Item) => `${SLOT_LABEL[slot]} note${many ? `: ${b.name}` : ''}`;
  const show = (s: Slot) => {
    setSlot(s);
    setEditing(null);
  };
  return (
    <tr ref={tr} className="border-b border-zinc-900 bg-zinc-900/40" data-testid="desc-row" data-desc-for={rowKey} data-slot={slot}>
      <td />
      <td colSpan={cols - 1} className="px-2 py-2">
        <div
          className="relative space-y-2"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            discard.current = true;
            control.close(rowKey, bets);
          }}
        >
          {/* the slot on show and the switch, in the corner (as on a Slate card) */}
          <div className="absolute right-0 top-0 flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wide" data-testid="note-head">
            {SLOTS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === slot}
                className={`rounded px-1 leading-4 ${s === slot ? 'bg-sky-500/25 text-sky-100' : filled.includes(s) ? 'text-sky-300/80 hover:bg-zinc-800' : 'text-zinc-600 hover:bg-zinc-800 hover:text-zinc-300'}`}
                title={`${SLOT_LABEL[s]} note${filled.includes(s) ? '' : ' (empty)'}`}
                aria-label={`Show ${SLOT_LABEL[s]}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => show(s)}
                data-testid="note-slot"
                data-slot={s}
                data-filled={filled.includes(s) || undefined}
              >
                {SLOT_LABEL[s]}
              </button>
            ))}
            <button
              type="button"
              className="rounded px-1 leading-4 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              title={`Show the ${SLOT_LABEL[nextSlot(slot)]} note`}
              aria-label="Next note"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => show(nextSlot(slot))}
              data-testid="note-switch"
            >
              ⇄
            </button>
          </div>
          {items.map((b, i) => {
            const v = drafts[b.id]?.[field] ?? '';
            const typing = editing === b.id || !v.trim();
            // BT-111: a bet's pictures in the slot on show (a dutch's own notes take none)
            const isBet = b.id !== DUTCH;
            const thumbs = isBet ? picturesIn(pictures[b.id] ?? [], b.id, slot).map((p) => ({ key: p.id, src: pictureUrl(p.id), width: p.width, height: p.height, onRemove: () => void removePicture(p) })) : [];
            return (
              <div key={b.id} data-testid="desc-bet" data-dutch-note={b.id === DUTCH || undefined} className={i === 0 ? 'pr-44' : ''} {...(isBet ? pictureInput((files) => void addPictures(b.id, slot, files)) : {})}>
                {many && <div className="mb-1 text-xs font-semibold text-zinc-300 [overflow-wrap:anywhere]">{b.name}</div>}
                {typing ? (
                  <textarea
                    autoFocus={editing === b.id || (i === 0 && !many)}
                    className="field min-h-14 w-full resize-y whitespace-pre-wrap py-1 text-xs [overflow-wrap:anywhere]"
                    rows={Math.min(8, Math.max(2, v.split('\n').length))}
                    value={v}
                    onChange={(e) => set(b.id, e.target.value)}
                    onFocus={() => setEditing(b.id)}
                    placeholder={PLACEHOLDER[slot]}
                    aria-label={label(b)}
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    className="min-h-14 cursor-text whitespace-pre-wrap rounded border border-transparent px-2 py-1 text-xs text-zinc-200 [overflow-wrap:anywhere] hover:border-zinc-700"
                    title="Click to edit"
                    aria-label={`Edit the ${label(b)}`}
                    onClick={() => setEditing(b.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setEditing(b.id);
                      }
                    }}
                    data-testid="note-text"
                  >
                    <NoteText text={v} />
                  </div>
                )}
                <PictureStrip thumbs={thumbs} label={`${SLOT_LABEL[slot]}${many ? ` ${b.name}` : ''}`} />
              </div>
            );
          })}
          <AngleLines bets={bets} />
          <p className="text-[11px] text-zinc-500">A click elsewhere saves · Esc closes without saving · Ctrl+V or drop a picture to add it</p>
        </div>
      </td>
    </tr>
  );
}
