'use client';

// BT-246: "Results are in": what the app filled in, settled or corrected once the games were over (src/lib/results.ts), and
// the player bets it could not read (BT-247: nothing to undo there). On
// every page, and on every visit until it is closed. Undo per line, and for all of them.

import { boxCheck, ownLeg } from '@/lib/extras';
import { askOpen, checksOpen, unplaced, unseen, type NoteKind } from '@/lib/results';
import { useApp } from './AppProvider';
import { BoxButtons } from './Extras';
import { betsOfKey, useOpenRow } from './useOpenLadder';
import { WhoIsThis } from './WhoIsThis';

const TONE: Record<NoteKind, string> = { filled: 'text-zinc-300', settled: 'text-sky-300', corrected: 'text-amber-300', unread: 'text-zinc-400' };

export function ResultsIn() {
  // BT-312: a hypothetical mission's bets settle by themselves too; they have no row in the log to open
  const { resultNotes, bets: log, allBets: bets, undoResults, seeResults, answerResult, nba, names, sameNames } = useApp();
  const open = useOpenRow();
  const notes = unseen(resultNotes);
  if (!notes.length) return null;
  // BT-276: the names no box score has, with every sport they were typed under
  const whos = notes.map((n) => unplaced(n, bets, { ...nba, notes: resultNotes, names, sameNames }));
  const idsOf = (id: string) => [...new Set(whos.flat().flatMap((w) => (w.id.slice(w.id.indexOf('|')) === id.slice(id.indexOf('|')) ? [w.id] : [])))];
  const left = notes.filter((n) => !n.undone && n.kind !== 'unread');
  return (
    <section aria-label="Results are in" className="fixed right-4 top-16 z-40 flex max-h-[min(70vh,36rem)] w-[26rem] max-w-[calc(100vw-2rem)] flex-col rounded-lg border border-sky-700 bg-zinc-900 text-sm shadow-2xl" data-testid="results-in">
      <header className="flex items-center gap-3 border-b border-zinc-800 px-4 py-2.5">
        <h2 className="flex-1 font-semibold text-zinc-100">Results are in</h2>
        {left.length > 1 && (
          <button type="button" className="text-xs font-semibold text-amber-300 hover:text-amber-200" onClick={() => undoResults(left.map((n) => n.id))}>
            Undo all
          </button>
        )}
        <button type="button" className="btn px-2 py-0.5 text-xs" title="Close this; the results stay" onClick={() => seeResults(notes.map((n) => n.id))}>
          Got it
        </button>
      </header>
      <ul className="divide-y divide-zinc-800 overflow-y-auto">
        {notes.map((n, at) => {
          const rows = betsOfKey(n.key, log);
          const asks = (n.asks ?? []).filter((a) => askOpen(a, bets).length > 0);
          const checks = checksOpen(n, bets);
          const answered = n.kind === 'unread' && !!(n.asks || n.checks) && !asks.length && !checks.length;
          return (
            <li key={n.id} className={`flex items-start gap-3 px-4 py-2 ${n.undone ? 'opacity-60' : ''}`} data-testid="result-line" data-kind={n.kind}>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {rows.length ? (
                  <button type="button" className="text-left font-medium text-zinc-100 hover:underline" title="Show it in the Bets log" onClick={() => open(n.key, rows)}>
                    {n.name}
                  </button>
                ) : (
                  <span className="font-medium text-zinc-100">{n.name}</span>
                )}
                <p className={`text-xs font-semibold ${n.undone ? 'text-zinc-400' : checks.length ? 'text-amber-300' : TONE[n.kind]}`}>{n.undone ? 'Undone: as you left it' : answered ? 'Answered' : n.said}</p>
                {n.lines.map((l) => (
                  <p key={l} className="text-xs text-zinc-400">
                    {l.startsWith(`${n.name} → `) ? l.slice(n.name.length + 3) : l}
                  </p>
                ))}
                {[...new Map(whos[at]!.map((w) => [w.id, w])).values()].map((w) => (
                  <WhoIsThis key={w.id} name={w.name} games={w.games} ids={idsOf(w.id)} />
                ))}
                {!n.undone &&
                  checks.map((x) => (
                    <p key={`${x.bet}${x.i}`} className="mt-1">
                      <BoxButtons check={boxCheck(ownLeg(bets.find((b) => b.id === x.bet)!, x.i))!} at={x} />
                    </p>
                  ))}
                {!n.undone && asks.map((a) => (
                  <p key={`${a.text}${a.actual}`} className="mt-1 flex gap-2" role="group" aria-label={a.text}>
                    <button type="button" className="btn px-2 py-0.5 text-xs" onClick={() => answerResult(a, true)}>
                      Yes, it won
                    </button>
                    <button type="button" className="btn px-2 py-0.5 text-xs" onClick={() => answerResult(a, false)}>
                      No, it lost
                    </button>
                  </p>
                ))}
              </div>
              {!n.undone && n.kind !== 'unread' && (
                <button type="button" className="text-xs font-semibold text-amber-300 hover:text-amber-200" aria-label={`Undo: ${n.name}`} onClick={() => undoResults([n.id])}>
                  Undo
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
