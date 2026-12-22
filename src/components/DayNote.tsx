'use client';

// BT-93: a day's note, the same note in two places: the top of the Calendar's day panel (`DayNoteBlock`) and the
// Bets page's day header (`DayNoteChip`: "+ note", or the note's first line; a click opens the whole text). Saved on
// Enter and on click-away alike (Shift+Enter starts a new line); Esc leaves it as it was. Empty text removes it.

import { useState } from 'react';
import { useApp } from './AppProvider';
import { firstLine } from '@/lib/dayNotes';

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

/** The Bets day header's note: "+ note", or the first line; a click opens the whole text to read and change. */
export function DayNoteChip({ date, open, onOpen: setOpen }: { date: string; open: boolean; onOpen(o: boolean): void }) {
  const { dayNotes } = useApp();
  const note = dayNotes[date] ?? '';
  return (
    <span className="relative inline-flex min-w-0 items-center" data-testid="day-note">
      <button
        type="button"
        className={`max-w-[22rem] truncate rounded px-1 text-[10px] font-semibold leading-4 ${note ? 'text-amber-200/90 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-800 hover:text-white'}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={note || 'Add a note for this day'}
        data-testid="day-note-chip"
      >
        {note ? `✎ ${firstLine(note)}` : '+ note'}
      </button>
      {open && (
        <span className="absolute left-0 top-full z-30 mt-1 w-96 rounded-md border border-zinc-700 bg-zinc-950 p-1.5 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <NoteBox date={date} initial={note} done={() => setOpen(false)} />
        </span>
      )}
    </span>
  );
}
