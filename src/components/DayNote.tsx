'use client';

// BT-93: a day's note, the same note in two places: the top of the Calendar's day panel (`DayNoteBlock`) and the
// Bets page, on a line of its own right under the day's bar (`DayNoteLine`, BT-287; the bar has the "✎", `DayNoteChip`). Saved on
// Enter and on click-away alike (Shift+Enter starts a new line); Esc leaves it as it was. Empty text removes it.

import { useEffect, useRef, useState } from 'react';
import { useApp } from './AppProvider';

/** The text box: saves on Enter and on blur, Esc cancels. Clicks and keys stay inside (the row / panel never sees them). */
function NoteBox({ date, initial, done, className }: { date: string; initial: string; done(): void; className?: string }) {
  const { saveDayNote } = useApp();
  const [text, setText] = useState(initial);
  const [closed, setClosed] = useState(false);
  const finish = (save: boolean) => {
    if (closed) return;
    setClosed(true);
    if (save) void saveDayNote(date, text);
    done();
  };
  return (
    <textarea
      autoFocus
      rows={Math.min(8, Math.max(2, text.split('\n').length))}
      className={`w-full resize-y rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs leading-5 text-zinc-100 outline-none focus:border-sky-500 ${className ?? ''}`}
      placeholder="A note for this day (Enter saves, Shift+Enter new line)"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          finish(true);
        }
      }}
      onBlur={() => finish(true)}
      aria-label="Day note"
      data-testid="day-note-input"
    />
  );
}

/** The day panel's note: its whole text, or "+ Add a note"; a click edits it. */
export function DayNoteBlock({ date }: { date: string }) {
  const { dayNotes } = useApp();
  const note = dayNotes[date] ?? '';
  const [editing, setEditing] = useState<string | null>(null);
  const isEditing = editing === date;
  return (
    <div className="mt-1.5" data-testid="panel-note">
      {isEditing ? (
        <NoteBox key={date} date={date} initial={note} done={() => setEditing(null)} />
      ) : note ? (
        <button type="button" className="block w-full whitespace-pre-wrap rounded border border-amber-400/20 bg-amber-400/5 px-2 py-1 text-left text-xs leading-5 text-amber-100 [overflow-wrap:anywhere] hover:border-amber-400/40" onClick={() => setEditing(date)} title="Edit the note" data-testid="day-note-text">
          {note}
        </button>
      ) : (
        <button type="button" className="rounded px-1 text-[11px] font-semibold leading-5 text-zinc-500 hover:bg-zinc-800 hover:text-white" onClick={() => setEditing(date)} data-testid="day-note-add">
          + Add a note
        </button>
      )}
    </div>
  );
}

/** The Bets day bar's "✎": opens the note's line under it, to write or change it. */
export function DayNoteChip({ date, onOpen }: { date: string; onOpen(): void }) {
  const { dayNotes } = useApp();
  const says = dayNotes[date] ? 'Change the note of this day' : 'Add a note for this day';
  return (
    <button
      type="button"
      className={`shrink-0 rounded px-1 text-xs font-semibold leading-4 hover:bg-zinc-800 ${dayNotes[date] ? 'text-amber-200/90' : 'text-zinc-500 hover:text-white'}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title={says}
      aria-label={says}
      data-testid="day-note-chip"
    >
      ✎
    </button>
  );
}

/** BT-287: the note as the first line of its day in the bets table: whole, never cut, and written right there. No note, no line. */
export function DayNoteLine({ date, cols, open, onOpen }: { date: string; cols: number; open: boolean; onOpen(o: boolean): void }) {
  const { dayNotes } = useApp();
  const note = dayNotes[date] ?? '';
  const row = useRef<HTMLTableRowElement>(null);
  // opened from a bar that is stuck, the line may be under it
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  if (!note && !open) return null;
  return (
    <tr ref={row} className="scroll-mt-[calc(var(--bar)+91px)]" data-testid="day-note-line">
      <td colSpan={cols} className="px-2 py-1.5">
        {open ? (
          <NoteBox date={date} initial={note} done={() => onOpen(false)} className="block min-h-12 text-sm [field-sizing:content]" />
        ) : (
          <button
            type="button"
            className="block w-full whitespace-pre-wrap rounded px-1 text-left text-sm leading-5 text-amber-200/90 [overflow-wrap:anywhere] hover:bg-zinc-800"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(true);
            }}
            title="Change the note"
            data-testid="day-note-text"
          >
            {note}
          </button>
        )}
      </td>
    </tr>
  );
}
