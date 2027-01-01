'use client';

import { usePathname } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { normalize } from '@/lib/autocomplete';
import { emptyLeg, formToBet, newForm } from '@/lib/form';
import { formatMoney, formatOdds } from '@/lib/money';
import { parseQuickAdd, quickAddLegs, splitQuickAddText } from '@/lib/quickadd';
import { moneyPreview, previewText, unitsToMoney } from '@/lib/units';
import { newRolloverId, SHOT_TARGET } from '@/lib/rollover';
import { autoBankable, tickStarts } from '@/lib/autoBank';
import { useSure } from './Sure';
import { BankOnWinTick } from './BankOnWin';
import { footballBet, specialChoices } from '@/lib/occasion';
import { OccasionTicks, SpecialList } from './Occasion';
import { isUndoKey } from '@/lib/undo';
import { useApp } from './AppProvider';
import { useHiddenLadder } from './useOpenLadder';
import { Autocomplete } from './Autocomplete';
import { withPicks } from '@/lib/angle';
import { goalDefault } from '@/lib/ladderGoal';
import { offPlanText, planMatches } from '@/lib/plannedBets';
import { useTakeOff } from './OffPlan';
import { TwiceLine, TwiceTick } from './TwiceTick';
import { pairInputs } from '@/lib/twice';

/** One line, e.g. "150 @2.10 lakers ml" + Enter: saved as pending with the last-used defaults. */
export function QuickAdd() {
  const { bets, suggestFor, defaults, create, createMany, openNew, notify, notifySaved, undo, units, appSettings, setPlanOpen, plannedBets } = useApp();
  const path = usePathname();
  const hiddenLadder = useHiddenLadder();
  const takeOff = useTakeOff();
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  // BT-87: "Bank it if it wins" for the next bet added here ("#bank" on the line does the same)
  // BT-174: until it is clicked it is as the setting says
  const [bankPick, setBankPick] = useState<boolean | null>(null);
  const bankOn = tickStarts(bankPick, appSettings.bankWins);
  // BT-120: "TV game" and "Special game" for the next bet added here ("#tv" / "#special" on the line do the same)
  const [tvOn, setTvOn] = useState(false);
  const [special, setSpecial] = useState<string[] | null>(null);
  const typed = parseQuickAdd(line);
  // BT-212: a no brainer is logged twice, unless this is unticked
  const [twicePick, setTwicePick] = useState<boolean>();
  const canTwice = !!typed.noBrainer && !typed.ladder;
  const twiceOn = canTwice && (twicePick ?? true);
  const typedMoney = typed.money ?? defaults.money;
  const typedSize = typed.units ? units.unitSizes[typedMoney] : 1;
  const bankAllowed = (typed.odds == null || typed.odds < SHOT_TARGET) && (typed.money ?? defaults.money) !== 'bonus' && !typed.ladder;
  const ref = useRef<HTMLInputElement>(null);
  const sure = useSure();

  // Empty line: recent whole lines (stake @odds text) to repeat a bet. Typing: the text part is completed from past bet texts.
  const recentLines = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const b of [...bets].sort((a, c) => (a.createdAt < c.createdAt ? 1 : -1))) {
      const l = `${b.money === 'hypothetical' ? 'H$' : b.money === 'bonus' ? 'B$' : ''}${b.stake} @${formatOdds(b.odds)} ${b.betText}`.trim();
      if (!seen.has(normalize(l))) {
        seen.add(normalize(l));
        out.push(l);
      }
      if (out.length >= 8) break;
    }
    return out;
  }, [bets]);

  // BT-38: a stake typed in units ("1,5u") shows what it is in money before Enter, or why it cannot be read
  const unitPreview = useMemo(() => {
    const p = parseQuickAdd(line);
    if (p.stake == null) return null;
    const money = p.money ?? defaults.money;
    // 2026-11-28: a hypothetical stake typed as money shows what it is in units
    if (!p.units) return money === 'hypothetical' && units.unitSizes.hypothetical && p.stake > 0 ? { ok: true as const, text: moneyPreview(p.stake, units.unitSizes.hypothetical, money, formatMoney) } : null;
    const r = unitsToMoney(p.stake, money, units.unitSizes);
    return r.ok ? { ok: true as const, text: previewText(p.stake, r.amount, money, formatMoney) } : { ok: false as const, text: r.error };
  }, [line, defaults.money, units.unitSizes]);

  const clearMarks = () => {
    setTvOn(false);
    setSpecial(null);
    setTwicePick(undefined);
  };

  const submit = async () => {
    const text = line.trim();
    if (!text || busy) return;
    const parsed = parseQuickAdd(text);
    let p = parsed;
    if (parsed.units && parsed.stake != null) {
      const r = unitsToMoney(parsed.stake, parsed.money ?? defaults.money, units.unitSizes);
      // no unit size for that money type: nothing is saved, the line stays
      if (!r.ok) return notify(r.error, 'error');
      p = { ...parsed, stake: r.amount };
    }
    const legs = quickAddLegs(p.betText);
    const bankOnWin = (bankOn || !!p.bankOnWin) && !p.ladder;
    const tvGame = tvOn || !!p.tvGame;
    const specialSet = special ?? (p.special ? [] : null);
    const base = {
      ...newForm(defaults),
      ...(p.money ? { money: p.money } : {}),
      noBrainer: !!p.noBrainer,
      tvGame,
      special: specialSet,
      // BT-94: an "@2h" ending
      part: p.part ?? ('full' as const),
      timeLeft: p.timeLeft ?? '',
      had: p.scoreIn ?? (p.had == null ? '' : String(p.had)),
      minIn: p.minIn == null ? '' : String(p.minIn),
      // BT-17: a solo, or a combination with its legs; never a combination without legs (the last-used type)
      type: legs ? ('combination' as const) : ('solo' as const),
      legs: legs ? legs.map((selection) => ({ ...emptyLeg(defaults.sport), selection })) : [],
    };
    if (!p.ok) {
      openNew({ type: base.type, legs: base.legs, stake: p.stake != null ? String(p.stake) : '', odds: p.odds != null ? String(p.odds) : '', betText: p.betText, noBrainer: base.noBrainer, tvGame, special: specialSet, part: base.part, timeLeft: base.timeLeft, had: base.had, minIn: base.minIn, bankOnWin, twice: twicePick, ...(p.money ? { money: p.money } : {}) });
      setBankPick(null);
      clearMarks();
      notify(`${p.reason}: finish the bet in the form`);
      setLine('');
      return;
    }
    const v = formToBet({ ...base, stake: String(p.stake), odds: String(p.odds), betText: p.betText });
    if (!v.ok) {
      openNew({ type: base.type, legs: base.legs, stake: String(p.stake), odds: String(p.odds), betText: p.betText, money: base.money, noBrainer: base.noBrainer, part: base.part, timeLeft: base.timeLeft, had: base.had, minIn: base.minIn, bankOnWin, twice: twicePick });
      notify(v.error, 'error');
      return;
    }
    if (!(await sure([v.value], { times: twiceOn ? 2 : 1 }))) return;
    setBusy(true);
    try {
      // BT-35: "ladder" on the line: rung 1 of a new ladder
      // BT-165: no form here to ask in: the planned picks it matches come off, and the notice and its undo say so
      const off = planMatches(plannedBets, [v.value], v.value.gameDate);
      const said = off.length ? `Bet added · ${offPlanText(off)}` : undefined;
      const input = withPicks([v.value], off)[0]!;
      const both = canTwice && (twicePick ?? true) ? pairInputs([{ ...input, bankOnWin: bankOnWin && autoBankable(v.value) }]) : null;
      const saved = await takeOff(off, said ?? '', async () => (both ? createMany(both) : [await create(p.ladder ? { ...input, rolloverId: newRolloverId(), ladder: { ...p.ladder, goalAmount: p.ladder.goalAmount ?? goalDefault(appSettings.goalUnits, input.money, units.unitSizes), taken: false } } : { ...input, bankOnWin: bankOnWin && autoBankable(v.value) })]));
      const made = saved[0]!;
      setLine('');
      setBankPick(null);
      clearMarks();
      if (!hiddenLadder(made, said)) notifySaved(saved, `${formatMoney(p.stake, v.value.money)} @${formatOdds(p.odds)} ${p.betText}`.trim(), said);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
      ref.current?.focus();
    }
  };

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="relative flex items-center gap-2">
        <div
          className="relative min-w-0 flex-1"
          // the box is empty after a bet is added: Ctrl+Z there undoes that bet (with text in it, it undoes typing)
          onKeyDownCapture={(e) => {
            if (!line && isUndoKey(e.nativeEvent)) {
              e.preventDefault();
              e.stopPropagation();
              undo();
            }
          }}
        >
          <Autocomplete
            ref={ref}
            value={line}
            onChange={setLine}
            getSuggestions={(q) => (line.trim() ? (q.trim() ? suggestFor('betText', q) : []) : recentLines)}
            toQuery={(v) => splitQuickAddText(v).text}
            applySuggestion={(v, s) => (v.trim() ? splitQuickAddText(v).prefix + s : s)}
            placeholder="Quick add: 150 @2.10 lakers ml"
            title='Quick add: "150 @2.10 lakers ml" then Enter. "1u" = 1 unit (unit sizes on the Bankroll page). "B$150" = bonus money, "H$150" = hypothetical, "R$150" = real. "ladder" (or "ladder:1600", its goal) starts a ladder. "#nb" marks a no brainer. "#bank" banks it if it wins. "#tv" = TV game, "#special" = Special game.'
            aria-label="Quick add"
            data-testid="quick-add"
            className="field w-full"
          />
          {unitPreview && (
            <span
              className={`pointer-events-none absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded bg-zinc-900 px-1.5 text-[11px] tabular-nums ${unitPreview.ok ? 'text-sky-300' : 'text-amber-300'}`}
              data-testid="unit-preview"
            >
              {unitPreview.text}
            </span>
          )}
        </div>
        {/* BT-351: in half a small screen the ticks and the forms are behind "⋯" */}
        <div className={`contents ${more ? 'slim:flex' : 'slim:hidden'} slim:absolute slim:right-0 slim:top-[calc(100%+3.25rem)] slim:z-40 slim:w-72 slim:flex-wrap slim:items-center slim:gap-3 slim:rounded-b-md slim:border slim:border-t-0 slim:border-zinc-700 slim:bg-zinc-900 slim:p-3`}>
        {canTwice && <TwiceTick compact on={twiceOn} onChange={setTwicePick} />}
        {twiceOn && typed.stake != null && typedSize && <TwiceLine stake={typed.stake * typedSize} money={typedMoney} />}
        <BankOnWinTick compact on={bankOn} allowed={bankAllowed} onChange={setBankPick} />
        <OccasionTicks compact tv={tvOn} onTv={setTvOn} special={special} onSpecial={setSpecial} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          Add
        </button>
        <button type="button" className="btn hidden px-2 slim:inline-flex" aria-label="More ways to add" aria-expanded={more} title="The full form, a planned bet, and the ticks for the bet typed here" onClick={() => setMore((m) => !m)} data-testid="quick-more">
          ⋯
        </button>
        <div className={`contents ${more ? 'slim:flex' : 'slim:hidden'} slim:absolute slim:right-0 slim:top-full slim:z-40 slim:mt-1 slim:h-12 slim:w-72 slim:items-center slim:gap-2 slim:rounded-t-md slim:border slim:border-b-0 slim:border-zinc-700 slim:bg-zinc-900 slim:px-3`} onClick={() => setMore(false)}>
        <button type="button" className="btn whitespace-nowrap" onClick={() => openNew()} title="Full form (N)">
          Full form
        </button>
        {/* BT-142 */}
        {path === '/' && (
          <button type="button" className="btn whitespace-nowrap" onClick={() => setPlanOpen(true)} title="Write down a bet you mean to make: it counts for nothing until you place it">
            + Plan a bet
          </button>
        )}
        </div>
      </div>
      {special && <SpecialList special={special} choices={specialChoices(footballBet([defaults.sport]), bets, special)} onChange={setSpecial} />}
    </form>
  );
}
