'use client';

// BT-289: the line under the INJURY label: who, when he left and a few words, all optional. Who is the bet's own player when it
// has one, and when he left comes from the game's substitutions when they say it.

import { useEffect, useRef, useState } from 'react';
import { withBase } from '@/lib/base';
import { isInjuryLabel } from '@/lib/injury';
import { BOX_VERSION, leftAt, type BoxScores } from '@/lib/playerBox';
import { namesOf } from '@/lib/nicknames';
import { MAX_BOXES, playersOn } from '@/lib/results';
import type { Bet, LabelInjury } from '@/lib/types';
import { useApp } from './AppProvider';

type Props = { label: string; value: LabelInjury | null; onChange(v: LabelInjury): void; /** The bets it is on, as they are now. */ on(): Bet[]; /** Fills in what it can by itself. */ fill?: boolean; name?: string };

/** Nothing for any other label. */
export function InjuryBox(props: Props) {
  return isInjuryLabel(props.label) ? <Boxes {...props} /> : null;
}

function Boxes({ value, onChange, on, fill = true, name = 'Injury details' }: Props) {
  const { bets, nba, sameNames } = useApp();
  // the players and the games as they were when the label was put on
  const [about] = useState(() => playersOn(on(), bets, { ...nba, notes: [], sameNames }));
  const [boxes, setBoxes] = useState<BoxScores | null>(null);
  // typed in or emptied by hand: his from then on
  const [own, setOwn] = useState(!!value?.left && !value.box);
  const [asks, setAsks] = useState(fill);
  const who = value?.who ?? '';
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  useEffect(() => {
    if (fill && !latest.current.value && about.player) latest.current.onChange({ who: about.player });
  }, [fill, about]);
  const ids = about.games.join(',');
  useEffect(() => {
    if (!asks || !ids || ids.split(',').length > MAX_BOXES) return;
    let gone = false;
    fetch(withBase(`/api/box-scores?ids=${ids}&v=${BOX_VERSION}`))
      .then((r) => (r.ok ? (r.json() as Promise<BoxScores>) : null))
      .then((b) => !gone && setBoxes(b))
      // not there: the box stays empty for him to type
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [asks, ids]);
  useEffect(() => {
    if (own || !boxes) return;
    const { value: now, onChange: change } = latest.current;
    const left = who.trim() ? leftAt(namesOf(`${about.sport}|${who}`, sameNames), boxes) : null;
    if ((left ?? '') !== (now?.left ?? '')) change({ ...now, left: left ?? undefined, box: left ? true : undefined });
  }, [own, boxes, who, about, sameNames]);
  const box = 'field py-0.5 text-xs';
  return (
    <fieldset className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded border border-rose-400/30 bg-rose-500/5 px-2 py-1 text-xs text-zinc-400" aria-label={name} data-testid="injury-box">
      <input
        className={`${box} w-32`}
        value={who}
        maxLength={60}
        placeholder="who"
        aria-label="Who got hurt"
        onChange={(e) => {
          setAsks(true);
          onChange({ ...value, who: e.target.value });
        }}
      />
      <label className="flex items-center gap-1">
        left
        <input
          className={`${box} w-20`}
          value={value?.left ?? ''}
          maxLength={20}
          placeholder="Q2 4:10"
          aria-label="When he left"
          onChange={(e) => {
            setOwn(true);
            onChange({ ...value, left: e.target.value, box: undefined });
          }}
        />
      </label>
      {value?.box && <span className="text-zinc-500">(from the box score)</span>}
      <input className={`${box} w-44`} value={value?.words ?? ''} maxLength={80} placeholder="ankle, did not return" aria-label="About the injury" onChange={(e) => onChange({ ...value, words: e.target.value })} />
    </fieldset>
  );
}
