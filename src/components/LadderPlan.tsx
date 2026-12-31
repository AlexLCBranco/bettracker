'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDate, formatDayMonth, parseDateInput, todayISO } from '@/lib/dates';
import { isAnglePick, pickWhy } from '@/lib/angle';
import { plannedOf, planOutlook, WHY_MAX } from '@/lib/ladderPlan';
import { formatMoney, formatOdds, oddsFromText } from '@/lib/money';
import type { Bet, PickAngle, PlannedPick } from '@/lib/types';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { SpotBox } from './Spot';
import { SpotChip } from './SpotChip';
import { spotText } from '@/lib/spot';
import { DateField } from './DateField';
import { OddsInput } from './OddsInput';
import { Odds } from './OddsTips';
import { AddMoneyForm } from './LadderMoney';
import { SkipAsk, SkipWhy } from './Skipped';
import { skipPick } from '@/lib/skipForm';
import { chainOrder, ridesOn, rungsOf } from '@/lib/rollover';
import { asLegs } from '@/lib/ladderLegs';
import { takesMoney } from '@/lib/ladderSeed';
import type { Rollover } from './useRollover';

const PLACE = {
  playing: { label: 'Place as leg', title: 'Place it on the ladder now, next to the legs still playing', all: 'Place all as legs', allTitle: 'Place every planned pick on the ladder now, next to the legs still playing' },
  open: { label: 'Place as next rung', title: 'Place it as the next rung, with the whole payout', all: 'Place all as next rung', allTitle: 'Place every planned pick together as the next rung, with the whole payout' },
};

/** The picks planned next on a ladder: added, changed, placed when he is ready, or taken off. Once it is over: LadderAfter. */
export function LadderPlan({ chain, state, rollover, onGoal }: { chain: Bet[]; state: keyof typeof PLACE; rollover: Rollover; onGoal: (() => void) | null }) {
  const { bets, units, saveSkippedBet, undoGroup, notify } = useApp();
  // BT-180: the money that can be put into it; null: none now
  const takes = takesMoney(chain);
  // the pick being typed: 'new', 'skip' (BT-146), 'money' (BT-180), or the id of the one being changed
  const [typing, setTyping] = useState<string | null>(null);
  // BT-146: the planned pick being skipped, waiting for its why
  const [skipping, setSkipping] = useState<string | null>(null);
  // it goes where it would have been a rung: after the ladder's last one now
  const skipped = (p: PlannedPick, why: string, noBrainer = false) => {
    const last = chainOrder(chain).at(-1)!;
    const v = skipPick(p, why, { ladder: { id: last.rolloverId!, after: last.id }, book: last.book, sport: asLegs(last).at(-1)?.sport ?? '', money: ridesOn(rungsOf(chain).at(-1)!).money, noBrainer }, units.unitSizes);
    if (!v.ok) notify(v.error, 'error');
    return v.ok ? v.value : null;
  };
  const skipPlanned = (p: PlannedPick, why: string) => {
    const s = skipped(p, why);
    if (!s) return;
    setSkipping(null);
    void undoGroup(`Skipped: ${p.selection}`, `rollover:${s.ladder}`, async () => {
      rollover.setPlanned(chain, picks.filter((x) => x.id !== p.id), `Not planned any more: ${p.selection}`);
      saveSkippedBet(s);
    });
  };
  const picks = plannedOf(chain);
  const outlook = planOutlook(chain, bets);
  const put = (p: PlannedPick) => rollover.setPlanned(chain, picks.some((x) => x.id === p.id) ? picks.map((x) => (x.id === p.id ? p : x)) : [...picks, p], picks.some((x) => x.id === p.id) ? `Planned pick changed: ${p.selection}` : `Planned: ${p.selection}`);
  const link = 'rounded border border-dashed border-zinc-700 px-1.5 text-[11px] leading-5 text-zinc-300 hover:border-zinc-500 hover:text-white';
  return (
    <div className="mt-1 space-y-1 text-xs" data-testid="ladder-plan" onClick={(e) => e.stopPropagation()}>
      {picks.map((p) =>
        typing === p.id ? (
          <PlanForm
            key={p.id}
            pick={p}
            onSave={(next) => {
              put(next);
              setTyping(null);
            }}
            onClose={() => setTyping(null)}
          />
        ) : (
          <div key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-dashed border-zinc-700 px-2 py-1" data-testid="planned-pick">
            <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">Planned</span>
            <button type="button" className="min-w-0 text-left text-zinc-200 [overflow-wrap:anywhere] hover:underline" title="Change it" onClick={() => setTyping(p.id)}>
              {p.selection}
            </button>
            <span className="tabular-nums text-zinc-400"><PlannedOdds p={p} /></span>
            <PlannedDay date={p.date} />
            <span className="ml-auto flex gap-1">
              <button type="button" className="rounded px-1.5 font-semibold text-indigo-200 hover:bg-indigo-600/30" title={PLACE[state].title} onClick={() => rollover.placePlanned(chain, p)}>
                {PLACE[state].label}
              </button>
              <button type="button" className="rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="You are not placing it: write down why" aria-label={`Skip ${p.selection}`} onClick={() => setSkipping(p.id)}>
                Skip
              </button>
              <button type="button" className="rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Take it off the plan" aria-label={`Remove planned ${p.selection}`} onClick={() => rollover.setPlanned(chain, picks.filter((x) => x.id !== p.id), `Not planned any more: ${p.selection}`)}>
                ✕
              </button>
            </span>
            <PlannedWhy p={p} />
            {skipping === p.id && <SkipAsk onSkip={(why) => skipPlanned(p, why)} onClose={() => setSkipping(null)} />}
          </div>
        ),
      )}
      {(outlook || picks.length > 1) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-2">
          {outlook && (
            <span className="text-zinc-400" data-testid="plan-outlook">
              With the planned: <Odds text={formatOdds(outlook.odds, 2)} />, pays {formatMoney(outlook.amount, outlook.money)} if it all wins
            </span>
          )}
          {picks.length > 1 && (
            <button type="button" className="ml-auto rounded border border-indigo-500/50 px-1.5 font-semibold leading-5 text-indigo-200 hover:bg-indigo-600/30" title={PLACE[state].allTitle} onClick={() => rollover.placeAll(chain)} data-testid="place-all">
              {PLACE[state].all}
            </button>
          )}
        </div>
      )}
      {typing === 'new' ? (
        <PlanForm onSave={(p) => put(p)} onClose={() => setTyping(null)} stay />
      ) : typing === 'skip' ? (
        <PlanForm
          add="Add skipped"
          skip
          startDay={formatDate(todayISO())}
          onSave={(p, why, noBrainer) => {
            const s = skipped(p, why ?? '', noBrainer);
            if (!s) return;
            saveSkippedBet(s);
            setTyping(null);
          }}
          onClose={() => setTyping(null)}
        />
      ) : typing === 'money' && takes ? (
        <AddMoneyForm ladder={chain[0]!.rolloverId!} money={takes} onClose={() => setTyping(null)} />
      ) : (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={link} title="A pick you mean to add: it counts for nothing until you place it" onClick={() => setTyping('new')} data-testid="plan-add">
            + Plan next
          </button>
          <button type="button" className={link} title="A bet you did not put on this ladder, and why: it changes nothing on it" onClick={() => setTyping('skip')} data-testid="skip-add">
            + Skipped
          </button>
          {takes && (
            <button type="button" className={link} title="Put more money into this ladder: it goes on its next rung" onClick={() => setTyping('money')} data-testid="money-add">
              Add money…
            </button>
          )}
          {onGoal && (
            <button type="button" className={link} title="Give this ladder a goal: the amount you want it to reach" onClick={onGoal} data-testid="goal-add">
              + Goal
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** BT-291: why he likes it, whole, on a line of its own under the pick. */
export const PlannedWhy = ({ p }: { p: PlannedPick }) => (
  <>
    <SpotChip spot={p.spot} className="" />
    {p.why && (
      <span className="basis-full text-zinc-400 [overflow-wrap:anywhere]" data-testid="planned-why">
        {p.why}
      </span>
    )}
  </>
);

export const PlannedOdds = ({ p }: { p: PlannedPick }) => (p.odds == null ? 'no odds yet' : <>@ <Odds text={formatOdds(p.odds, 2)} /></>);

/** A planned pick's game day, amber once it has passed (not when its result is in). */
export function PlannedDay({ date, settled = false }: { date: string; settled?: boolean }) {
  const today = todayISO();
  if (!date) return null;
  const late = date < today && !settled;
  return (
    <span className={late ? 'text-amber-300' : 'text-zinc-400'} title={late ? 'Its game day has passed' : undefined} data-testid="planned-day">
      {date === today ? 'today' : formatDayMonth(date)}
    </span>
  );
}

/** `stay`: it empties for the next pick after each one; Esc closes it. `startDay`: a new pick's game day, dd/mm/yyyy. `add`: the button's words for a new pick. `skip` (BT-146): it is a skipped bet: asks why, and whether it was a no brainer. `line` (BT-181): it is always there: it takes the cursor only when `focus` is on (and calls `onClose` to turn it off), Esc empties it, and nothing closes it. */
export function PlanForm({ pick, onSave, onClose, stay = false, startDay = '', add = 'Plan it', skip = false, line = false, focus = false }: { pick?: PlannedPick & PickAngle; onSave(p: PlannedPick & PickAngle, why?: string, noBrainer?: boolean): void; onClose(): void; stay?: boolean; startDay?: string; add?: string; skip?: boolean; line?: boolean; focus?: boolean }) {
  const { suggestFor } = useApp();
  const [text, setText] = useState(pick?.selection ?? '');
  const [price, setPrice] = useState(pick?.odds == null ? '' : formatOdds(pick.odds));
  // null: untouched, so a line left open overnight is on the new day
  const [dayTyped, setDay] = useState<string | null>(pick ? (pick.date ? formatDate(pick.date) : '') : null);
  const day = dayTyped ?? startDay;
  const [why, setWhy] = useState('');
  // BT-291: on an angle pick these words are its reason
  const angle = !!pick && isAnglePick(pick);
  const [words, setWords] = useState(pick ? pickWhy(pick) : '');
  const [spot, setSpot] = useState(pick?.spot ?? '');
  const [noBrainer, setNoBrainer] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const empty = () => {
    setText('');
    setPrice('');
    setWords('');
    setSpot('');
    setDay(null);
  };
  useEffect(() => {
    if (!focus) return;
    box.current?.querySelector('input')?.focus();
    // asked for once: the next "+ Plan a bet" asks again
    onClose();
  }, [focus, onClose]);
  const odds = price.trim() ? oddsFromText(price) : null;
  const date = day.trim() ? parseDateInput(day) : '';
  const ready = !!text.trim() && (!price.trim() || (odds != null && odds > 1)) && date != null && (!skip || !!why.trim());
  return (
    <form
      ref={box}
      className="flex flex-wrap items-start gap-2"
      data-testid="plan-form"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        if (line) {
          empty();
          (e.target as HTMLElement).blur();
        }
        onClose();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        onSave({ id: pick?.id ?? crypto.randomUUID(), selection: text.trim(), odds, date: date ?? '', ...(skip ? {} : { [angle ? 'reason' : 'why']: words.trim() || undefined, spot: spotText(spot) || undefined }), ...(pick?.result ? { result: pick.result } : {}) }, why, noBrainer);
        if (!stay) return;
        empty();
        box.current?.querySelector('input')?.focus();
      }}
    >
      <Autocomplete autoFocus={!line} className="field w-48 py-0.5 text-xs" value={text} onChange={setText} getSuggestions={(q) => (q ? suggestFor('selection', q) : [])} placeholder="Pacers ML" aria-label={skip ? 'Skipped pick' : 'Planned pick'} />
      <span className="w-32">
        <OddsInput className="field py-0.5 text-xs" value={price} onChange={setPrice} placeholder="odds (optional)" aria-label={skip ? 'Skipped odds' : 'Planned odds'} />
      </span>
      {!skip && <input className="field min-w-48 max-w-md flex-1 py-0.5 text-xs" value={words} onChange={(e) => setWords(e.target.value)} maxLength={WHY_MAX} placeholder="why (optional)" title="A few words on why: they go in the bet's Pre note when you place it" aria-label="Planned why" />}
      {!skip && <SpotBox small chips={0} value={spot} onChange={setSpot} label="Planned spot" placeholder="spot (optional)" />}
      <DayInput value={day} onChange={setDay} label={skip ? 'Skipped game day' : 'Planned game day'} />
      {skip && (
        <>
          <span className="w-56">
            <SkipWhy className="field py-0.5 text-xs" value={why} onChange={setWhy} />
          </span>
          <label className="flex items-center gap-1 py-0.5 text-zinc-300">
            <input type="checkbox" checked={noBrainer} onChange={(e) => setNoBrainer(e.target.checked)} />
            No brainer
          </label>
        </>
      )}
      <button type="submit" className="btn py-0.5 text-xs" disabled={!ready}>
        {pick ? 'Save' : add}
      </button>
      {!line && (
        <button type="button" className="py-0.5 text-zinc-400 hover:text-white" onClick={onClose}>
          Close
        </button>
      )}
    </form>
  );
}

/** A game day typed: "20/12", "today", "tomorrow"; a red border while it does not read. */
export function DayInput({ value, onChange, label }: { value: string; onChange(v: string): void; label: string }) {
  return <DateField small className="w-32" value={value} onChange={onChange} placeholder="20/12" title="Game day: dd/mm, today or tomorrow" aria-label={label} />;
}
