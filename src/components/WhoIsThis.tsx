'use client';

// BT-276: under a "could not read: no such name" line of "Results are in": who that is, said once. The players are the ones of
// the game's box score; a click joins the name to the player (src/lib/sameNames.ts, as in "Players & teams": kept, in the
// backup, undone with Undo), and AppProvider reads every bet with that name again.

import { useState } from 'react';
import { withBase } from '@/lib/base';
import { normalize } from '@/lib/normalize';
import { BOX_VERSION, type BoxScores } from '@/lib/playerBox';
import { MAX_BOXES, type Unplaced } from '@/lib/results';
import { joinChanges } from '@/lib/sameNames';
import { useApp } from './AppProvider';

/** `ids`: the name under each sport it was typed with. */
export function WhoIsThis({ name, games, ids }: Pick<Unplaced, 'name' | 'games'> & { ids: string[] }) {
  const { sameNames, changeSameNames } = useApp();
  const [players, setPlayers] = useState<string[] | 'loading' | 'failed' | null>(null);
  const [find, setFind] = useState('');
  const load = () => {
    setPlayers('loading');
    fetch(withBase(`/api/box-scores?ids=${games.slice(0, MAX_BOXES).join(',')}&v=${BOX_VERSION}`))
      .then((r) => (r.ok ? (r.json() as Promise<BoxScores>) : Promise.reject(new Error(String(r.status)))))
      .then((boxes) => {
        const played = Object.values(boxes).flatMap((b) => b.players.filter((p) => p.game).map((p) => p.name));
        setPlayers(played.length ? [...new Set(played)].sort((a, b) => a.localeCompare(b)) : 'failed');
      })
      .catch(() => setPlayers('failed'));
  };
  const pick = (player: string) => {
    const changes = Object.assign({}, ...ids.map((id) => joinChanges(sameNames, id, `${id.slice(0, id.indexOf('|'))}|${normalize(player)}`))) as Record<string, string | null>;
    if (Object.keys(changes).length) changeSameNames(changes, `${name} is ${player}`);
  };
  if (!Array.isArray(players))
    return (
      <p className="mt-1 text-xs text-zinc-400">
        <button type="button" className="btn px-2 py-0.5 text-xs" disabled={players === 'loading'} aria-label={`Who is ${name}?`} title={`Say which player "${name}" is; the app remembers it`} onClick={load}>
          Who is this?
        </button>
        {players === 'failed' && ' The players of this game could not be loaded.'}
      </p>
    );
  const shown = players.filter((p) => normalize(p).includes(normalize(find)));
  return (
    <div className="mt-1 rounded border border-zinc-700 p-2" role="group" aria-label={`Who is ${name}?`}>
      <div className="flex items-center gap-2">
        <input className="input min-w-0 flex-1 px-2 py-0.5 text-xs" placeholder={`Who is ${name}?`} aria-label="Find a player" value={find} autoFocus onChange={(e) => setFind(e.target.value)} />
        <button type="button" className="text-xs text-zinc-400 hover:text-zinc-200" onClick={() => setPlayers(null)}>
          Close
        </button>
      </div>
      <div className="mt-2 flex max-h-40 flex-wrap gap-1 overflow-y-auto">
        {shown.map((p) => (
          <button key={p} type="button" className="btn px-1.5 py-0.5 text-xs" onClick={() => pick(p)}>
            {p}
          </button>
        ))}
        {!shown.length && <span className="text-xs text-zinc-500">No such player in this game.</span>}
      </div>
    </div>
  );
}
