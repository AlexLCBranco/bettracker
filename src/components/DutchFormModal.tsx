'use client';

import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Field } from '@/lib/autocomplete';
import { SPOT } from '@/lib/spot';
import { SpotBox } from './Spot';
import { GoingBackNote } from './GoingBack';
import { SpotWarning } from './SpotWarning';
import { useSure } from './Sure';
import { cutDraftParts, draftLeague, draftOnlyLive, draftSpot, draftPart, draftToBets, logDraft, planDutchEdit, resolvedBooks, resolvedPicks, withDraftLeague, withDraftLeagues, withDraftSpot, type DraftLeg, type DutchDraft, type DutchDraftRow, type PickField, type ResolvedPick } from '@/lib/dutch';
import { outcomeTable, splitTotal } from '@/lib/dutching';
import { formatMoney, formatOdds, oddsFromText } from '@/lib/money';
import { RESULT_LABEL, RESULTS, type Bet, type BetInput, type Money, type Result } from '@/lib/types';
import { noteToSave, setCopiedLegResult, setSplitResult } from '@/lib/dutchCopy';
import type { DutchNotePatch } from '@/lib/dutchNotes';
import { planNote } from '@/lib/ladderPlan';
import { moneyPreview, parseStakeText, previewText, readStake } from '@/lib/units';
import { clashText, teamClashes } from '@/lib/clash';
import { dutchBankable, tickStarts } from '@/lib/autoBank';
import { parseDateInput, todayISO } from '@/lib/dates';
import { useApp } from './AppProvider';
import { Autocomplete } from './Autocomplete';
import { SituationSelect } from './SituationSelect';
import { DateField } from './DateField';
import { useGameNight } from './useGameNight';
import { BetsBefore, useBetsBefore } from './BetsBefore';
import { MoneySelect } from './Money';
import { OddsInput } from './OddsInput';
import { OutcomeTable } from './OutcomeTable';
import { UnitsAndMoney } from './BetTable';
import { footballBet, specialChoices } from '@/lib/occasion';
import { nationalTv } from '@/lib/boxScore';
import { OccasionTicks, SpecialList } from './Occasion';
import { useOffPlan } from './OffPlan';
import { useDropOriginal } from './DropOriginal';
import { OvertimePicker } from './OvertimePicker';
import { MIN_TITLE } from '@/lib/minutes';
import { cameIn, PartChips } from './PartChips';
import { takesScore } from '@/lib/teamPick';
import { isFootball } from '@/lib/tidy';
import { pickedPart, withDraftKnown, withDraftParts } from '@/lib/formReads';
import { KnownLine, useDraftKnown } from './useKnown';
import { PART_LABEL, partsFor, type GamePart } from '@/lib/part';
import { dutchMarket, followsSelections, withoutMarkets } from '@/lib/dutchMarket';
import { FORM_WINDOW, FormBar } from './FormBar';
import { TwiceLine, TwiceTick } from './TwiceTick';
import { InjuryBox } from './InjuryBox';
import { ReasonsBox } from './ReasonsBox';
import { useTwice } from './useTwice';
import { useRemoved } from './useRemoved';
import { pairInputs, tied } from '@/lib/twice';
import { ladderSource } from '@/lib/ladderStart';
import { dutchOnRung, firstSplitPatch } from '@/lib/ladderDutch';
import { betLabel } from '@/lib/dutch';
import { missionsFor } from '@/lib/missions';
import { ForMission } from './ForMission';

/** Logs a dutch as linked bets in one go: shared fields once, a book per selection, a game and market per leg. */
export function DutchFormModal() {
  const { dutchForm } = useApp();
  if (!dutchForm) return null;
  return <Body key={dutchForm.key} />;
}

const CHIPS: Record<PickField, 'games' | 'markets'> = { game: 'games', market: 'markets' };

function Body() {
  const { bankroll, dutchForm, bets, allBets, missions, defaults, units, appSettings, suggestFor, listFor, createMany, update, remove, closeDutch, notify, notifySaved, undoGroup, shareActuals, nba, saveDutchNote } = useApp();
  /** BT-12: editing a logged dutch: selections, odds and stakes become editable, splits can be added and removed. */
  const edit = dutchForm!.edit;
  // BT-232: the market is written from the selections until one is typed
  const [autoMarket, setAutoMarket] = useState(() => followsSelections(dutchForm!.draft));
  // BT-231: an "@4q" typed in the Betting Tool is the split's part of the game
  const [draft, setD] = useState<DutchDraft>(() => cutDraftParts(autoMarket ? withoutMarkets(dutchForm!.draft) : dutchForm!.draft));
  // BT-353: the part of the game the selections say, until one is clicked
  const onParts = withDraftParts(draft, autoMarket);
  const market = autoMarket ? dutchMarket(onParts) : '';
  // BT-277: the Game date follows its games' start until it is changed by hand
  const draftGames = resolvedPicks(draft, 'game');
  const night = useGameNight({
    games: [...draft.games, ...[...draftGames.rows.flat(), ...draftGames.shared].map((p) => p.value ?? '')].map((game) => ({ game, sport: draft.sport })),
    gameDate: draft.gameDate,
    placedDate: draft.placedDate,
    saved: !!edit,
    set: (v) => setD((x) => ({ ...x, gameDate: v })),
  });
  // BT-301: and each split's league its game's, when that is sure, until one is typed
  const read: DutchDraft = withDraftLeagues({ ...onParts, ...(autoMarket ? { markets: [market] } : {}), gameDate: night.value }, night.leagueOf);
  // BT-353: and how each pick went, when another bet on it is settled
  const known = useDraftKnown(read);
  const d = withDraftKnown(read, known);
  const league = draftLeague(d);
  const spot = draftSpot(d);
  const cutParts = () => setD(cutDraftParts);
  /** A total in units ("1u") is worth another amount in another money: the splits follow it. */
  const setMoney = (m: Money, hypoBonus: boolean) => {
    set('money', m);
    set('hypoBonus', hypoBonus || undefined);
    if (parseStakeText(totalText)?.units) setResplit(true);
  };
  /** The dutch's total stake is what you set; each split's stake follows from it and the odds. Until the total, an
   *  odds or the splits change, the stakes it opened with stay as they are. A rollover leg stakes the banked payout. */
  // BT-115: the box as it reads ("1u" for a new dutch), read again whenever the money changes
  const [totalText, setTotalText] = useState(() => {
    const draft = dutchForm!.draft;
    if (draft.stakeText != null) return draft.stakeText;
    const sum = Math.round(draft.rows.reduce((s, r) => s + r.stake, 0) * 100) / 100;
    return Number.isFinite(sum) ? String(sum) : '';
  });
  const readTotal = readStake(totalText, d.money, units.unitSizes);
  const editTotal = readTotal?.ok && readTotal.money === d.money ? readTotal.amount : NaN;
  const [changed, setResplit] = useState(false);
  // BT-236: a split taken off comes back in its place; with nothing else changed, at the stakes the dutch opened with
  const removed = useRemoved<DutchDraftRow>('Split', (at, row) => setD((x) => ({ ...x, rows: x.rows.toSpliced(at, 0, row) })));
  const resplit = changed || removed.count > 0;
  // BT-120: the TV box follows the schedule's national TV until it is ticked or unticked by hand (an edit: never)
  const [tvTouched, setTvTouched] = useState(!!edit || !!dutchForm!.draft.copied);
  // BT-198: a copy of a logged dutch, for a ladder: its results, labels, name and notes are here to change
  const { copied } = d;
  const sure = useSure();
  const original = useDropOriginal(copied ? [{ ids: bets.filter((b) => b.dutchId === copied.dutch).map((b) => b.id), name: copied.name }] : []);
  /** BT-289: the splits as bets, for who and which games they are on. */
  const drawn = (): Bet[] => {
    const v = draftToBets(d, '', 'draft');
    return v.ok ? v.value.map((b) => ({ ...b, id: '' }) as Bet) : [];
  };
  const setNote = (patch: DutchNotePatch) => setD((x) => ({ ...x, note: { ...x.note, ...patch } }));
  // on a rung being played its own legs are still to come: a split of it is not cashed out yet
  const results = d.rung ? LEG_RESULTS : RESULTS;
  // BT-212: "×2: log it twice", on by itself for a no brainer until it is clicked; not for a shot's or a ladder's dutch
  const twice = useTwice();
  const [twicePick, setTwicePick] = useState<boolean>();
  const canTwice = !edit && !d.rolloverId && !!d.noBrainer;
  const twiceOn = canTwice && (twicePick ?? true);
  // BT-352: the mission it is made for, as in the bet window (BT-312); not for a shot's or a ladder's dutch
  const [forMission, setForMission] = useState('');
  const offered = !edit && !d.rolloverId && !d.source && !d.hypoBonus ? missionsFor(missions, allBets, d.money, todayISO()) : [];
  const mission = offered.find((m) => m.id === forMission);
  const apart = mission?.counts === 'hypothetical';
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);

  const set = <K extends keyof DutchDraft>(k: K, v: DutchDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setLeg = (i: number, k: number, patch: Partial<DraftLeg>) =>
    setD((x) => ({ ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, legs: r.legs.map((l, m) => (m === k ? { ...l, ...patch } : l)) } : r)) }));
  const setShared = (k: number, patch: Partial<DraftLeg>) => setD((x) => ({ ...x, shared: x.shared.map((l, m) => (m === k ? { ...l, ...patch } : l)) }));
  /** What is typed in the Market(s) box takes the place of the one filled in; with none left it is filled in again. */
  const setMarkets = (chips: string[]) => {
    setAutoMarket(!chips.length);
    setChips('market', autoMarket ? chips.filter((c) => c !== market) : chips);
  };
  /** Adding or removing a chip; a removed chip is also taken off the legs that picked it. */
  const setChips = (field: PickField, chips: string[]) =>
    setD((x) => {
      const keep = (l: DraftLeg) => (l[field] && !chips.includes(l[field]!) && x[CHIPS[field]].includes(l[field]!) ? { ...l, [field]: '' } : l);
      return { ...x, [CHIPS[field]]: chips, rows: x.rows.map((r) => ({ ...r, legs: r.legs.map(keep) })), shared: x.shared.map(keep) };
    });

  const books = resolvedBooks(d.rows, defaults.book);
  const picks = { game: resolvedPicks(d, 'game'), market: resolvedPicks(d, 'market') };
  const setRow = (i: number, patch: Partial<DutchDraftRow>) => {
    if ('odds' in patch) setResplit(true);
    setD((x) => ({ ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  };
  const addRow = () => {
    setResplit(true);
    setD((x) => ({ ...x, rows: [...x.rows, { selection: '', legs: [{ selection: '', odds: null }], odds: NaN, stake: NaN, book: null }] }));
  };
  const removeRow = (i: number) => {
    const row = draft.rows[i]!;
    // an added split nothing was typed in is not worth an undo
    if (row.odds > 1 || row.legs.some((l) => l.selection.trim())) removed.keep(i, row);
    setD((x) => ({ ...x, rows: x.rows.toSpliced(i, 1) }));
  };
  const totalEditable = !d.rolloverId;
  const rides = formatMoney(d.rows.reduce((t, r) => t + r.stake, 0), d.money);
  // the stakes the splits get from the total (NaN while it or an odds can't be used)
  const split = totalEditable && resplit ? splitTotal(editTotal, d.rows.map((r) => r.odds)) : null;
  const stakes = totalEditable && resplit ? d.rows.map((_, i) => split?.[i] ?? NaN) : d.rows.map((r) => r.stake);
  // a copied cash-out follows its stake
  const rowsNow = d.rows.map((r, i) => ({ ...r, stake: stakes[i]!, ...(r.paid != null && resplit && stakes[i]! > 0 ? { cashout: String(Math.round(r.paid * stakes[i]! * 100) / 100) } : {}) }));
  const numbersOk = rowsNow.every((r) => r.odds > 1 && r.stake > 0);
  const total = numbersOk ? rowsNow.reduce((s, r) => s + r.stake, 0) : NaN;
  const combined = numbersOk ? 1 / d.rows.reduce((s, r) => s + 1 / r.odds, 0) : NaN;
  // BT-116: only a dutch below solo level (1.80) can bank itself when one selection wins; hidden, the tick is off
  const bankShown = !apart && numbersOk && dutchBankable({ combined, money: d.money, hypoBonus: d.hypoBonus, rolloverId: d.rolloverId });
  // BT-174: a new dutch's tick starts as the setting says until it is clicked
  const bankOn = tickStarts(d.bankOnWin, !edit && appSettings.bankWins);
  const toSave = { ...d, rows: rowsNow, bankOnWin: bankShown && bankOn, ...(mission ? { source: { kind: 'mission' as const, mission: mission.id } } : {}) };
  const outcomes = !numbersOk ? [] : outcomeTable(
    Math.round(total * 100) / 100,
    stakes,
    d.rows.map((r) => r.odds),
    d.shared.length > 0 || !!d.rung,
  );
  // BT-22: a team in two games on the game date (this dutch's games and every other bet's)
  const gameDateISO = (d.gameDate.trim() ? parseDateInput(d.gameDate) : null) ?? (d.placedDate.trim() ? parseDateInput(d.placedDate) : null);
  const editIds = new Set(edit?.bets.map((b) => b.id));
  // BT-327: his bets on the teams' earlier meetings: under the Game(s) box, and on a leg's row when its game is not in there
  const before = useBetsBefore(
    [
      ...d.games.map((game) => ({ key: 'games', game })),
      ...picks.game.rows.flatMap((legs, i) => legs.map((p, k) => ({ key: `${i}.${k}`, game: p.value ?? '' }))),
      ...picks.game.shared.map((p, k) => ({ key: `s${k}`, game: p.value ?? '' })),
    ],
    gameDateISO,
    [...editIds],
  );
  const clashes = gameDateISO ? teamClashes([...d.games, ...[...picks.game.rows.flat(), ...picks.game.shared].map((p) => p.value ?? '')], gameDateISO, bets.filter((b) => !editIds.has(b.id))) : [];
  // BT-120: the dutch's games (chips and picks) checked against the NBA schedule's national TV
  const tvOn = gameDateISO ? nationalTv(nba.schedule, nba.teams, [...d.games, ...[...picks.game.rows.flat(), ...picks.game.shared].map((p) => p.value ?? '')], gameDateISO) : '';
  // the box as shown and saved: the schedule's say until ticked or unticked by hand
  const tvShown = tvTouched ? !!d.tvGame : !!tvOn;
  // BT-165: the planned picks one of its splits looks like
  const offPlan = useOffPlan(d.rows.map((r) => ({ legs: [...r.legs, ...d.shared], betText: r.selection })), gameDateISO ?? todayISO(), !edit);
  // BT-340: read as it would be saved; nothing is said before it reads
  const asBets = !edit ? draftToBets(toSave, defaults.book, 'new') : null;
  const isCombo = (i: number) => d.rows[i]!.legs.length + d.shared.length >= 2 || !!d.rung;

  const saveEdit = async (e: NonNullable<typeof edit>) => {
    const v = planDutchEdit({ ...toSave, tvGame: tvShown }, e.bets, defaults.book, e.dutchId, undefined, units.unitSizes);
    if (!v.ok) {
      setError(v.error);
      return;
    }
    setSaving(true);
    // BT-212: its twin gets the same splits added and removed (an edit of one reaches it by itself)
    const twins = twice.twins(e.bets);
    // BT-352: a split added to a dutch made for a mission is made for it too
    const made = e.bets[0]?.source;
    if (made?.kind === 'mission') for (const c of v.plan.creates) c.source = made;
    const twinOf = (id: string) => twins?.[e.bets.findIndex((b) => b.id === id)]?.id;
    try {
      await shareActuals('Dutch edited', `dutch:${e.dutchId}`, async () => {
        for (const u of v.plan.updates) await update(u.id, u.patch, {});
        if (v.plan.creates.length) await createMany(twins ? v.plan.creates.flatMap((c) => tied(c, { ...c, dutchId: twins[0]!.dutchId, rolloverId: c.rolloverId && twins[0]!.rolloverId })) : v.plan.creates);
        for (const id of v.plan.deletes) await Promise.all([remove(id), ...(twinOf(id) ? [remove(twinOf(id)!)] : [])]);
      });
      const parts = [`${v.plan.updates.length} updated`, v.plan.creates.length && `${v.plan.creates.length} added`, v.plan.deletes.length && `${v.plan.deletes.length} removed`].filter(Boolean);
      notify(`Dutch saved: ${parts.join(', ')}`);
      closeDutch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (saving) return;
    if (edit) return saveEdit(edit);
    // BT-212: the shot or ladder it goes on is one of two
    const to = await twice.ask(d.ladder ? 'Next rung' : 'Next leg', d.rolloverId ? bets.filter((b) => b.rolloverId === d.rolloverId) : []);
    if (!to) return;
    // a draft that does not read says so below; the rung's own bet becomes a split of this one
    const read = draftToBets(toSave, defaults.book, 'new');
    if (read.ok && !(await sure(read.value, { without: [...original.going, ...(d.rung ? [d.rung.id, ...(d.rung.pair ? bets.filter((b) => b.pair?.id === d.rung!.pair!.id).map((b) => b.id) : [])] : [])], times: twiceOn || to.twins ? 2 : 1 }))) return;
    const drop = await original.ask();
    if (drop === false) return;
    setSaving(true);
    const newDutch = crypto.randomUUID();
    // BT-291: the why of the picks it takes off the plan is its Pre note, when it has none
    const why = planNote(offPlan.off, true);
    const note = noteToSave(why && !d.note?.preAnalysis?.trim() ? { ...d.note, preAnalysis: why } : d.note);
    // BT-123: "2 bets saved." with "Copy card"; the Betting Tool also clears itself (BT-9)
    const after = dutchForm!.onSaved;
    const said = offPlan.said('Dutch added');
    const onSaved = (made: Bet[]) => {
      if (apart) notify(`${said ?? 'Dutch added'}: on the mission's card, not in the bet log`, 'ok', true);
      else notifySaved(made, drop ? 'The original is deleted.' : undefined, said);
      after?.(made);
    };
    const rung = d.rung;
    // BT-186: on the rung being played, its own bet becomes the first split
    const make = async (inputs: BetInput[]): Promise<Bet[]> => {
      if (to.one)
        return undoGroup(rung ? 'Dutch on the rung being played' : 'Dutch added', `rollover:${d.rolloverId}`, async () => {
          void twice.apart(bets.filter((b) => b.rolloverId === d.rolloverId));
          return put(inputs);
        });
      return put(inputs);
    };
    const otherDutch = crypto.randomUUID();
    const put = (inputs: BetInput[]): Promise<Bet[]> => {
      const on = (r: Bet, mine: BetInput[]) => dutchOnRung(r, mine, d.rows.map((x) => (x.legs.length === 1 ? x.legs[0]!.odds : null)));
      const twins = to.twins;
      const theirs = twins ? inputs.map((i): BetInput => ({ ...i, dutchId: otherDutch, rolloverId: twins[0]!.rolloverId, ladder: i.ladder && { ...i.ladder, from: twins.find((b) => b.ladder)?.ladder?.from }, source: ladderSource(twins) })) : null;
      if (!rung) return createMany(theirs ? inputs.flatMap((i, k) => tied(i, theirs[k]!)) : twiceOn ? pairInputs(inputs) : inputs);
      const [first, ...rest] = on(rung, inputs);
      const rungTwin = twins?.find((b) => b.pair?.id === rung.pair?.id);
      const [firstToo, ...restToo] = rungTwin ? on(rungTwin, theirs!) : [];
      return undoGroup('Dutch on the rung being played', `rollover:${rung.rolloverId}`, async () => {
        // the new splits first: refused, the rung stays as it was
        const made = await createMany(rungTwin ? rest.flatMap((i, k) => tied(i, restToo[k]!)) : rest);
        // the rung keeps a label of its own; else the copied split's goes on it
        const labelled = (r: Bet, i: BetInput): Partial<BetInput> => ({ ...firstSplitPatch(i), ...(i.label && !r.label ? { label: i.label, labelWhy: i.labelWhy, labelReasons: i.labelReasons, labelInjury: i.labelInjury } : {}) });
        const mine = await update(rung.id, labelled(rung, first!), {});
        return [mine, ...(rungTwin ? [await update(rungTwin.id, labelled(rungTwin, firstToo!), {})] : []), ...made];
      });
    };
    const add = (inputs: BetInput[]) => offPlan.take('Dutch added', () => make(offPlan.mark(inputs)));
    // BT-198: its name and notes, and the original gone, in the same undo step
    const whole = (inputs: BetInput[]) =>
      !note && !drop
        ? add(inputs)
        : undoGroup(drop ? 'Dutch added, the original deleted' : 'Dutch added', d.rolloverId ? `rollover:${d.rolloverId}` : undefined, async () => {
            const made = await add(inputs);
            if (note) for (const id of [newDutch, ...(to.twins ? [otherDutch] : [])]) await saveDutchNote(id, note);
            await drop?.();
            return made;
          });
    // BT-224
    const sharing = (inputs: BetInput[]) => (inputs.some((i) => i.legs.some((l) => l.actual?.trim())) ? shareActuals('Dutch added', d.rolloverId ? `rollover:${d.rolloverId}` : undefined, () => whole(inputs)) : whole(inputs));
    const r = await logDraft({ ...toSave, tvGame: tvShown }, defaults.book, newDutch, sharing, onSaved);
    setSaving(false);
    if (r.ok) closeDutch();
    else setError(r.error);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDutch();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void save();
    }
  };

  // BT-231: set back to what the dutch is on, a split follows it again
  const partCell = (label: string, l: DraftLeg, of: ResolvedPick, onPick: (patch: Partial<DraftLeg>) => void, shared = false) => (
    <td className="w-36 py-1 pl-3">
      <PartCell
        {...draftPart(d, l, shared)}
        own={!!l.part}
        had={l.had}
        football={isFootball(l.sport || d.sport)}
        score={takesScore({ sport: l.sport || d.sport, game: l.game || d.games[0], market: of.value ?? '', selection: l.selection || d.rows.find((r) => r.legs.length === 1 && r.legs[0] === l)?.selection })}
        minIn={l.minIn}
        onMin={(minIn) => onPick({ minIn })}
        label={label}
        onPart={(part) => onPick(pickedPart(draft, d, l, autoMarket ? '' : (of.value ?? ''), part, shared))}
        onTimeLeft={(timeLeft) => onPick({ part: 'more', timeLeft })}
        onHad={(had) => onPick({ had })}
      />
    </td>
  );
  const pickCells = (label: string, at: string, legPicks: { game: ResolvedPick; market: ResolvedPick }, leg: DraftLeg, onPick: (patch: Partial<DraftLeg>) => void) =>
    (['game', 'market'] as const).map((f) => (
      <td key={f} className="py-1 pl-3">
        <PickCell
          field={f}
          chips={d[CHIPS[f]]}
          pick={leg[f] ?? ''}
          resolved={legPicks[f]}
          label={`${label} ${f}`}
          openList={f === 'market' ? () => listFor('market', d.sport, leg.game || d.games[0]) : undefined}
          suggest={(q) => suggestFor(f as Field, q, d.sport, leg.game || d.games[0])}
          onPick={(v) => onPick({ [f]: f === 'market' && autoMarket && v === market ? '' : v })}
        />
        {f === 'game' && <BetsBefore list={before.get(at)} />}
      </td>
    ));

  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && closeDutch()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={edit ? 'Edit dutch' : 'Log dutch'}
        className="card w-full max-w-5xl space-y-4 p-5"
        onKeyDown={onKeyDown}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{edit ? 'Edit dutch' : 'Log dutch as bets'}</h2>
          <span className="text-xs text-zinc-500">Enter saves · Esc closes</span>
        </div>

        {d.rolloverId && (
          <p className="rounded-md border border-sky-800 bg-sky-950/60 px-3 py-2 text-sm text-sky-200" data-testid="dutch-rollover-note">
            {d.rung ? (
              <>
                Ladder rung: these bets go on the rung being played, {d.rung.betText || betLabel(d.rung)} @ {formatOdds(d.rung.odds, 2)}, which is then on every one of them. They split its stake ({rides}).
              </>
            ) : d.ladder ? (
              <>Ladder rung: these bets are the ladder&apos;s next rung, staking all that rides ({rides}).</>
            ) : (
              <>Rollover leg: these bets are the shot&apos;s next leg, staking its whole banked payout ({rides}).</>
            )}
          </p>
        )}

        {copied && original.line}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <L label="Sport">
            <Autocomplete ref={first} value={d.sport} onChange={(v) => set('sport', v)} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Sport" />
          </L>
          <div className="min-w-0">
            <L label="Game(s)" group>
              <ChipsField chips={d.games} onChange={(c) => setChips('game', c)} suggest={(q) => suggestFor('game', q, d.sport)} label="Game(s)" noun="game" />
            </L>
            <BetsBefore list={before.get('games')} />
          </div>
          <L label="Market(s)" group>
            <ChipsField chips={d.markets} filled={autoMarket} onChange={setMarkets} openList={() => listFor('market', d.sport, d.games[0])} suggest={(q) => suggestFor('market', q, d.sport, d.games[0])} label="Market(s)" noun="market" />
          </L>
          <L label="League">
            <Autocomplete value={league.league} onChange={(v) => setD((x) => withDraftLeague(x, v))} getSuggestions={(q) => suggestFor('league', q, d.sport)} aria-label="League" placeholder={league.mixed ? 'more than one' : ''} title="The league of every selection; typed here, it goes on all of them" />
          </L>
          <div className="col-span-full flex min-w-0 flex-col gap-1">
            <span className="text-xs text-zinc-400">{SPOT}</span>
            <SpotBox value={spot.text} onChange={(v) => setD((x) => withDraftSpot(x, v))} placeholder={spot.mixed ? 'more than one' : 'the kind of situation it is'} />
            {asBets?.ok && <GoingBackNote of={{ ...asBets.value[0]!, legs: asBets.value.flatMap((b) => b.legs.map((l) => ({ ...l, selection: l.selection || b.betText }))) }} />}
            {/* BT-335 */}
            {!edit && <SpotWarning of={[...d.rows.flatMap((r, i) => r.legs.map((l, k) => ({ spot: l.spot ?? d.spot, market: picks.market.rows[i]?.[k]?.value ?? '' }))), ...d.shared.map((l, k) => ({ spot: l.spot ?? d.spot, market: picks.market.shared[k]?.value ?? '' }))]} />}
          </div>
          <L label="Placed date">
            <DateField value={d.placedDate} onChange={(v) => set('placedDate', v)} aria-label="Placed date" />
          </L>
          <L label="Game date">
            <DateField value={d.gameDate} onChange={night.change} aria-label="Game date" />
            {night.hint}
          </L>
          <L label="Money">
            <MoneySelect value={d.money} hypoBonus={(bankroll.hypoBonus.books.length > 0 && !d.rolloverId && !d.ladder) || d.hypoBonus ? !!d.hypoBonus : undefined} onChange={setMoney} disabled={!!d.rolloverId} />
          </L>
          <L label="Situation">
            <SituationSelect value={draftOnlyLive(d) ? 'live' : d.situation} onlyLive={draftOnlyLive(d)} onChange={(s) => set('situation', s)} label="Situation" />
          </L>
        </div>

        <ForMission offered={offered} mission={mission} onPick={setForMission} />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="Marks the whole dutch as a no brainer: its bet cell is highlighted in the table">
            <input type="checkbox" checked={!!d.noBrainer} onChange={(e) => set('noBrainer', e.target.checked)} aria-label="No brainer" />
            No brainer
          </label>
          {canTwice && <TwiceTick on={twiceOn} onChange={setTwicePick} />}
          {twiceOn && <TwiceLine stake={numbersOk ? Math.round(total * 100) / 100 : null} money={d.money} what="dutches" />}
          {bankShown && (
            <label className="flex w-fit items-center gap-1.5 text-sm text-zinc-300" title="When one selection wins and the rest lose, the dutch's return goes to Banked by itself, ready for its next leg. If more win, its normal win is banked and the extra waits for your answer">
              <input type="checkbox" checked={bankOn} onChange={(e) => set('bankOnWin', e.target.checked)} aria-label="Bank it if only one wins" />
              Bank it if only one wins
            </label>
          )}
          {/* BT-120: one set for the whole dutch */}
          <OccasionTicks
            tv={tvShown}
            onTv={(on) => {
              setTvTouched(true);
              set('tvGame', on);
            }}
            tvTitle={tvOn ? `On national TV: ${tvOn}` : undefined}
            special={d.special ?? null}
            onSpecial={(s) => set('special', s)}
          />
        </div>
        {d.special && <SpecialList special={d.special} choices={specialChoices(footballBet([d.sport]), bets, d.special)} onChange={(s) => set('special', s)} />}

        {/* BT-231: once for every split; not a <label>: a click on its caption would press the first chip */}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-zinc-400">Part of game (every split)</span>
          <PartChips football={isFootball(d.sport)} part={d.part} timeLeft={d.timeLeft} onChange={(part, timeLeft) => setD((x) => ({ ...x, part, timeLeft, partHeld: true }))} />
        </div>

        <table className="dutch-table w-full text-sm" aria-label="Bets to log">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
              <th className="py-2 pr-3 font-medium">Selection</th>
              <th className="px-3 py-2 text-right font-medium">Odds</th>
              <th className="px-3 py-2 text-right font-medium">Stake</th>
              <th className="w-40 py-2 pl-3 font-medium">Book</th>
              <th className="py-2 pl-3 font-medium">Part</th>
              <th className="py-2 pl-3 font-medium">Game</th>
              <th className="py-2 pl-3 font-medium">Market</th>
              {edit && <th className="w-8" />}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r, i) => {
              const combo = isCombo(i);
              // BT-353: a split not saved yet says how it went right here
              const toMake = !r.betId;
              return (
                <Fragment key={i}>
                  <tr className={combo || toMake ? '' : 'border-b border-zinc-900'} data-testid="dutch-log-row">
                    {edit ? (
                      <>
                        <td className="py-1.5 pr-3">
                          {combo ? (
                            <span className="text-zinc-100">{r.legs.map((l) => l.selection).filter(Boolean).join(' + ') || `Selection ${i + 1}`}</span>
                          ) : (
                            <input
                              className="field"
                              value={r.legs[0]?.selection ?? r.selection}
                              placeholder={`Selection ${i + 1}`}
                              onChange={(e) => setRow(i, { selection: e.target.value, legs: [{ ...r.legs[0]!, selection: e.target.value }] })}
                              onBlur={cutParts}
                              aria-label={`Selection ${i + 1} name`}
                            />
                          )}
                        </td>
                        <td className="w-28 px-3 py-1.5">
                          <EditOdds value={r.odds} onValue={(n) => setRow(i, { odds: n ?? NaN })} label={`Selection ${i + 1} odds`} />
                        </td>
                        <td className="w-28 px-3 py-1.5 text-right tabular-nums text-zinc-300" data-testid="dutch-split-stake" title="Follows from the total stake and the odds">
                          <StakeShown value={stakes[i]!} money={d.money} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 pr-3 text-zinc-100">{r.selection || `Selection ${i + 1}`}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatOdds(r.odds)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums" data-testid="dutch-split-stake" title={totalEditable ? 'Follows from the total stake and the odds' : undefined}>
                          <StakeShown value={stakes[i]!} money={d.money} />
                        </td>
                      </>
                    )}
                    <td className="py-1.5 pl-3">
                      <Autocomplete
                        value={books[i]!}
                        onChange={(v) =>
                          setD((x) => ({
                            ...x,
                            rows: x.rows.map((row, j) => (j === i ? { ...row, book: v } : row)),
                          }))
                        }
                        openList={() => listFor('book')} getSuggestions={(q) => suggestFor('book', q)}
                        aria-label={`Selection ${i + 1} book`}
                      />
                    </td>
                    {combo ? (
                      <td colSpan={3} className="py-2 pl-3 text-xs text-zinc-500">
                        Combination: per leg below
                      </td>
                    ) : (
                      <>
                        {partCell(`Selection ${i + 1}`, r.legs[0]!, picks.market.rows[i]![0]!, (p) => setLeg(i, 0, p))}
                        {pickCells(`Selection ${i + 1}`, `${i}.0`, { game: picks.game.rows[i]![0]!, market: picks.market.rows[i]![0]! }, r.legs[0]!, (p) => setLeg(i, 0, p))}
                      </>
                    )}
                    {edit && (
                      <td className="pl-2 text-right">
                        <button type="button" className="text-zinc-500 hover:text-red-400" title="Remove this split (its bet is deleted when you save)" aria-label={`Remove selection ${i + 1}`} onClick={() => removeRow(i)}>
                          ✕
                        </button>
                      </td>
                    )}
                  </tr>
                  {toMake && (
                    <tr className={combo ? '' : 'border-b border-zinc-900'} data-testid={copied ? 'dutch-copied-row' : 'dutch-result-row'}>
                      <td colSpan={edit ? 8 : 7} className="pb-2 pl-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-zinc-400">Result</span>
                              <ResultSelect value={r.result ?? 'pending'} results={results} label={`Selection ${i + 1} result`} onChange={(v) => setD((x) => setSplitResult(x, i, v))} />
                              {r.result === 'cash-out' && <input className="field w-28 py-0.5 text-xs" inputMode="decimal" value={rowsNow[i]!.cashout ?? ''} onChange={(e) => setRow(i, { cashout: e.target.value, paid: undefined })} placeholder="Cashed out" aria-label={`Selection ${i + 1} cash-out amount`} />}
                              {!combo && <HowItWent leg={r.legs[0]!} result={r.result ?? 'pending'} label={`Selection ${i + 1}`} onChange={(p) => setLeg(i, 0, p)} />}
                          {!combo && <KnownLine typed={read.rows[i]!.legs[0]} known={known.rows[i]![0]} />}
                          {copied && (
                            <>
                          <span className="w-44">
                            <Autocomplete className="field py-0.5 text-xs" value={r.label ?? ''} onChange={(v) => setRow(i, { label: v })} getSuggestions={(q) => suggestFor('label', q, d.sport)} placeholder="Label" aria-label={`Selection ${i + 1} label`} />
                          </span>
                          {r.label?.trim() && <input className="field w-56 py-0.5 text-xs" value={r.labelWhy ?? ''} maxLength={200} onChange={(e) => setRow(i, { labelWhy: e.target.value })} placeholder="Why this label" aria-label={`Selection ${i + 1} label why`} />}
                          <ReasonsBox label={r.label ?? ''} value={r.labelReasons ?? []} onChange={(v) => setRow(i, { labelReasons: v })} name={`Selection ${i + 1} reasons`} />
                          <InjuryBox label={r.label ?? ''} value={r.labelInjury ?? null} onChange={(v) => setRow(i, { labelInjury: v })} fill={false} on={() => drawn().slice(i, i + 1)} name={`Selection ${i + 1} injury details`} />
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                  {combo &&
                    r.legs.map((l, k) => (
                      <tr key={k} className={`text-xs text-zinc-300 ${k === r.legs.length - 1 ? 'border-b border-zinc-900' : ''}`} data-testid="dutch-log-leg">
                        {edit ? (
                          <>
                            <td className="py-1 pl-4 pr-3">
                              <input className="field py-0.5 text-xs" value={l.selection} placeholder={`Leg ${k + 1}`} onChange={(e) => setLeg(i, k, { selection: e.target.value })} onBlur={cutParts} aria-label={`Selection ${i + 1} leg ${k + 1} name`} />
                            </td>
                            <td className="px-3 py-1">
                              <EditOdds small value={l.odds} onValue={(n) => setLeg(i, k, { odds: n })} label={`Selection ${i + 1} leg ${k + 1} odds`} allowEmpty />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-1 pl-4 pr-3">↳ {l.selection}</td>
                            <td className="px-3 py-1 text-right tabular-nums text-zinc-400">{l.odds != null ? formatOdds(l.odds) : ''}</td>
                          </>
                        )}
                        <td colSpan={2} className="py-1 pl-3 text-zinc-500">
                          {toMake && <LegResult leg={l} label={`Selection ${i + 1} leg ${k + 1}`} onResult={(v) => setD((x) => setCopiedLegResult(x, i, k, v))} onChange={(p) => setLeg(i, k, p)} />}
                          {toMake && <KnownLine typed={read.rows[i]!.legs[k]} known={known.rows[i]![k]} />}
                          {d.shared.length > 0 && k === r.legs.length - 1 ? `+ shared: ${d.shared.map((x) => x.selection).join(', ')}` : ''}
                        </td>
                        {partCell(`Selection ${i + 1} leg ${k + 1}`, l, picks.market.rows[i]![k]!, (p) => setLeg(i, k, p))}
                        {pickCells(`Selection ${i + 1} leg ${k + 1}`, `${i}.${k}`, { game: picks.game.rows[i]![k]!, market: picks.market.rows[i]![k]! }, l, (p) => setLeg(i, k, p))}
                        {edit && <td />}
                      </tr>
                    ))}
                </Fragment>
              );
            })}
            {d.shared.map((l, k) => (
              <tr key={`s${k}`} className="border-b border-zinc-900 bg-indigo-500/5 text-xs text-zinc-300" data-testid="dutch-log-shared">
                <td className="py-1 pl-2 pr-3">
                  <span className="flex items-center">
                    <span className="mr-1.5 rounded bg-indigo-500/20 px-1.5 py-0.5 font-semibold text-indigo-300">Shared</span>
                    {edit ? <input className="field py-0.5 text-xs" value={l.selection} onChange={(e) => setShared(k, { selection: e.target.value })} onBlur={cutParts} aria-label={`Shared leg ${k + 1} name`} /> : l.selection}
                  </span>
                </td>
                <td className="px-3 py-1 text-right tabular-nums text-zinc-400">
                  {edit ? <EditOdds small value={l.odds} onValue={(n) => setShared(k, { odds: n })} label={`Shared leg ${k + 1} odds`} allowEmpty /> : l.odds != null ? formatOdds(l.odds) : ''}
                </td>
                <td colSpan={2} className="py-1 pl-3 text-zinc-500">
                  {!edit && <LegResult leg={l} label={`Shared leg ${k + 1}`} onResult={(v) => setD((x) => setCopiedLegResult(x, null, k, v))} onChange={(p) => setShared(k, p)} />}
                  <KnownLine typed={read.shared[k]} known={known.shared[k]} />
                  on every bet
                </td>
                {partCell(`Shared leg ${k + 1}`, l, picks.market.shared[k]!, (p) => setShared(k, p), true)}
                {pickCells(`Shared leg ${k + 1}`, `s${k}`, { game: picks.game.shared[k]!, market: picks.market.shared[k]! }, l, (p) => setShared(k, p))}
                {edit && <td />}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-xs text-zinc-400">
              <td className="py-2 pr-3">
                {d.rows.length} bets · combined odds · total stake
                {edit && (
                  <button type="button" className="btn ml-3 py-0.5 text-xs" onClick={addRow}>
                    + Add split
                  </button>
                )}
                {removed.line && <span className="ml-3">{removed.line}</span>}
              </td>
              <td className="px-3 py-2 text-right tabular-nums" data-testid="dutch-form-odds">
                {numbersOk ? formatOdds(combined, 2) : '-'}
              </td>
              {totalEditable ? (
                <td className="w-28 px-3 py-2 align-top" title="The dutch's total stake (money, or units like 10u): each split's stake follows from it and the odds">
                  <TotalStake
                    money={d.money}
                    text={totalText}
                    onText={(t) => {
                      setTotalText(t);
                      setResplit(true);
                    }}
                    label="Total stake"
                  />
                </td>
              ) : (
                <td className="px-3 py-2 text-right tabular-nums" data-testid="dutch-form-total">
                  {numbersOk ? formatMoney(total, d.money) : '-'}
                </td>
              )}
              <td colSpan={edit ? 5 : 4} />
            </tr>
          </tfoot>
        </table>
        <p className="text-xs text-zinc-500">
          {totalEditable && 'Set the total stake (money, or units like 10u): each split gets the share that makes every selection return the same. '}
          {edit && 'Saving updates the bets in place: results already set stay. A removed split deletes its bet; an added split is a new bet. '}
          Each selection is saved as its own bet, with the result set here (a selection with legs as a combination bet at its total odds), linked as one dutch. A book, game or market you pick is copied to the rows below
          it until you change those. The part of the game is on every split, not on a shared leg, until you change it on one. The market follows the selections until you type one.
        </p>

        <div className="rounded-md border border-zinc-800 p-3">
          <OutcomeTable rows={outcomes} money={d.money} look="compact" />
        </div>

        {copied && (
          <div className="grid gap-3 md:grid-cols-3" data-testid="dutch-copied-note">
            <L label="Dutch name">
              <input className="field" value={d.note?.name ?? ''} maxLength={200} onChange={(e) => setNote({ name: e.target.value })} placeholder="Written from its selections" aria-label="Dutch name" />
            </L>
            <L label="Dutch label">
              <Autocomplete value={d.note?.label ?? ''} onChange={(v) => setNote({ label: v, labelLink: null })} getSuggestions={(q) => suggestFor('label', q, d.sport)} aria-label="Dutch label" />
            </L>
            <div>
              <ReasonsBox label={d.note?.label ?? ''} value={d.note?.labelReasons ?? []} onChange={(v) => setNote({ labelReasons: v })} name="Dutch reasons" />
              <InjuryBox label={d.note?.label ?? ''} value={d.note?.labelInjury ?? null} onChange={(v) => setNote({ labelInjury: v })} fill={false} on={drawn} name="Dutch injury details" />
            </div>
            {(['preAnalysis', 'liveAnalysis', 'postAnalysis'] as const).map((k) => (
              <L key={k} label={NOTE_LABEL[k]}>
                <textarea className="field min-h-16" value={d.note?.[k] ?? ''} onChange={(e) => setNote({ [k]: e.target.value })} aria-label={`Dutch ${NOTE_LABEL[k]} note`} />
              </L>
            ))}
          </div>
        )}

        {clashes.map((c) => (
          <p key={c.team} className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300" data-testid="team-clash">
            ⚠ {clashText(c)}
          </p>
        ))}

        <FormBar>
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          {offPlan.lines}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={closeDutch}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {edit ? 'Save changes' : d.rung ? `Log ${d.rows.length} bets on this rung` : d.ladder ? `Log ${d.rows.length} bets as the next rung` : d.rolloverId ? `Log ${d.rows.length} bets as the next leg` : `Log ${d.rows.length} bets${twiceOn ? ' twice' : ''}`}
            </button>
          </div>
        </FormBar>
      </form>
    </div>
  );
}

const LEG_RESULTS: Result[] = ['pending', 'won', 'lost', 'void'];
const NOTE_LABEL = { preAnalysis: 'Pre', liveAnalysis: 'Live', postAnalysis: 'Post' } as const;

// BT-198, BT-353: how a split or leg went, his to change
function ResultSelect({ value, results, label, onChange }: { value: Result; results: readonly Result[]; label: string; onChange(r: Result): void }) {
  return (
    <select className="field w-28 py-0.5 text-xs" value={value} onChange={(e) => onChange(e.target.value as Result)} aria-label={label}>
      {results.map((r) => (
        <option key={r} value={r}>
          {RESULT_LABEL[r]}
        </option>
      ))}
    </select>
  );
}

function HowItWent({ leg, result, label, onChange }: { leg: DraftLeg; result: Result; label: string; onChange(patch: Partial<DraftLeg>): void }) {
  return (
    <>
      <input className="field w-28 py-0.5 text-xs" value={leg.actual ?? ''} onChange={(e) => onChange({ actual: e.target.value, actualHeld: true })} placeholder="What happened" aria-label={`${label} what happened`} />
      <OvertimePicker value={leg.overtime ?? null} result={result} name={label} onChange={(overtime) => onChange({ overtime })} />
    </>
  );
}

function LegResult({ leg, label, onResult, onChange }: { leg: DraftLeg; label: string; onResult(r: Result): void; onChange(patch: Partial<DraftLeg>): void }) {
  return (
    <span className="mb-1 flex flex-wrap items-center gap-2">
      <ResultSelect value={leg.result ?? 'pending'} results={LEG_RESULTS} label={`${label} result`} onChange={onResult} />
      <HowItWent leg={leg} result={leg.result ?? 'pending'} label={label} onChange={onChange} />
    </span>
  );
}

/** Several values as chips: Enter or comma adds the typed value, Backspace on an empty box removes the last one. `filled`: written by the app, a typed value takes its place. */
function ChipsField({ chips, filled, onChange, suggest, openList, label, noun }: { openList?(): string[]; chips: string[]; filled?: boolean; onChange(chips: string[]): void; suggest(q: string): string[]; label: string; noun: string }) {
  const [text, setText] = useState('');
  const add = (vals: string[]) => {
    const next = [...chips];
    for (const v of vals.map((x) => x.trim())) if (v && !next.includes(v)) next.push(v);
    if (next.length !== chips.length) onChange(next);
  };
  return (
    <div className="space-y-1">
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1" data-testid={`chips-${noun}`}>
          {chips.map((c) => (
            <span key={c} className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200" data-testid="chip">
              {c}
              {!filled && (
                <button type="button" className="text-zinc-500 hover:text-white" onClick={() => onChange(chips.filter((x) => x !== c))} aria-label={`Remove ${noun} ${c}`}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      <Autocomplete
        value={text}
        placeholder={filled ? `Type another ${noun} to replace it` : chips.length ? `Add another ${noun}` : `Type a ${noun}, Enter to add`}
        onChange={(v) => {
          if (v.includes(',')) {
            const parts = v.split(',');
            add(parts.slice(0, -1));
            setText(parts.at(-1)!);
          } else setText(v);
        }}
        onAccept={(v) => {
          add([v]);
          setText('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && text.trim()) {
            e.preventDefault();
            add([text]);
            setText('');
          } else if (e.key === 'Backspace' && !text && chips.length && !filled) {
            e.preventDefault();
            onChange(chips.slice(0, -1));
          }
        }}
        onBlur={() => {
          if (text.trim()) {
            add([text]);
            setText('');
          }
        }}
        openList={openList && (() => openList().filter((s) => !chips.includes(s)))}
        getSuggestions={(q) => suggest(q).filter((s) => !chips.includes(s))}
        aria-label={label}
      />
    </div>
  );
}

/** BT-231: a split's part of the game (grey while it is the dutch's), and what the player had coming in. */
function PartCell(props: { football: boolean; score: boolean; part: GamePart; timeLeft: string; own: boolean; had?: string; minIn?: string; onMin(m: string): void; label: string; onPart(p: GamePart): void; onTimeLeft(t: string): void; onHad(h: string): void }) {
  const { part, label } = props;
  const box = cameIn(props.score, props.football);
  return (
    <span className="flex flex-wrap items-center gap-1">
      <select className={`field w-20 py-0.5 text-xs ${props.own ? '' : 'text-zinc-500'}`} value={part} onChange={(e) => props.onPart(e.target.value as GamePart)} aria-label={`${label} part of game`} title={props.own ? 'Its own part of the game' : 'Follows the part of game above'}>
        {partsFor(props.football, part).map((p) => (
          <option key={p} value={p}>
            {PART_LABEL[p]}
          </option>
        ))}
      </select>
      {part === 'more' && <input className="field py-0.5 text-xs" value={props.timeLeft} onChange={(e) => props.onTimeLeft(e.target.value)} placeholder={props.football ? '20 min left in 2H' : '5 min left in 3Q'} aria-label={`${label} time left`} maxLength={60} />}
      {part !== 'full' && <input className="field w-12 py-0.5 text-xs" inputMode={box.inputMode} value={props.had ?? ''} onChange={(e) => props.onHad(e.target.value)} placeholder={props.score ? box.placeholder : 'had'} title={`${box.name}: ${box.title}`} aria-label={`${label} ${box.name.toLowerCase()}`} maxLength={7} />}
      {part === 'more' && !props.score && <input className="field w-12 py-0.5 text-xs" inputMode="decimal" value={props.minIn ?? ''} onChange={(e) => props.onMin(e.target.value)} placeholder="min" title={`Min coming in: ${MIN_TITLE}`} aria-label={`${label} min coming in`} maxLength={4} />}
    </span>
  );
}

const OTHER = '\u0000other';

/** A leg's game or market: one of the chips, "Other…" to type one, or nothing (the leg above's, or the only chip). */
function PickCell(props: { field: PickField; chips: string[]; pick: string; resolved: ResolvedPick; label: string; suggest(q: string): string[]; openList?(): string[]; onPick(v: string): void }) {
  const { chips, pick, resolved, label } = props;
  const [other, setOther] = useState(false);
  const missing = resolved.value == null;
  if (other || (pick && !chips.includes(pick))) {
    return (
      <Autocomplete
        autoFocus={other}
        className="field py-0.5 text-xs"
        value={pick}
        onChange={props.onPick}
        onBlur={() => setOther(false)}
        openList={props.openList}
        getSuggestions={props.suggest}
        aria-label={label}
        placeholder={`Type a ${props.field}`}
      />
    );
  }
  const blankLabel = pick ? '(clear)' : missing ? `— pick ${props.field} —` : resolved.value || '—';
  return (
    <select
      className={`field py-0.5 text-xs ${!pick ? 'text-zinc-500' : ''} ${missing ? 'border-red-500' : ''}`}
      value={pick}
      aria-label={label}
      aria-invalid={missing}
      title={!pick && resolved.value ? `${resolved.value} (not picked on this leg: the only one, or copied from above)` : undefined}
      onChange={(e) => {
        if (e.target.value === OTHER) setOther(true);
        else props.onPick(e.target.value);
      }}
    >
      <option value="">{blankLabel}</option>
      {chips.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
      <option value={OTHER}>Other…</option>
    </select>
  );
}

/** A labelled field. `group`: a div, for a field holding several controls (chips and their × buttons). */
function L({ label, group, children }: { label: string; group?: boolean; children: ReactNode }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </Tag>
  );
}

/** An editable odds box in the edit form (any format, BT-16): reports the decimal value, NaN while unreadable. */
function EditOdds({ value, onValue, label, allowEmpty, small }: { value: number | null; onValue(n: number | null): void; label: string; allowEmpty?: boolean; small?: boolean }) {
  const shown = () => (value == null || !Number.isFinite(value) ? '' : formatOdds(value));
  const read = (t: string) => (t.trim() ? (oddsFromText(t) ?? NaN) : allowEmpty ? null : NaN);
  const [text, setText] = useState(shown);
  // the box is another split's now (one above it was taken off or put back): its odds, not the ones typed here
  const [was, setWas] = useState(value);
  if (!Object.is(was, value)) {
    setWas(value);
    if (!Object.is(read(text), value)) setText(shown());
  }
  return (
    <OddsInput
      className={`field text-right ${small ? 'py-0.5 text-xs' : ''}`}
      value={text}
      onChange={(t) => {
        setText(t);
        onValue(read(t));
      }}
      aria-label={label}
    />
  );
}

/** A split's stake: H$ with a unit size shows its units with the money beside them, like the bets table. */
function StakeShown({ value, money }: { value: number; money: Money }) {
  const { units } = useApp();
  if (!Number.isFinite(value)) return <>-</>;
  const size = units.unitSizes[money];
  return money === 'hypothetical' && size ? <UnitsAndMoney units={value / size} money={value} type={money} /> : <>{formatMoney(value, money)}</>;
}

/** The dutch's total stake: money ("100") or units ("10u", at the money type's unit size now), with a preview. */
function TotalStake({ text, money, onText, label }: { text: string; money: Money; onText(t: string): void; label: string }) {
  const { units } = useApp();
  const r = readStake(text, money, units.unitSizes);
  const bad = text.trim() !== '' && !(r?.ok && r.amount > 0);
  const size = units.unitSizes[money];
  const hint = r?.ok && r.amount > 0 ? (r.units != null ? previewText(r.units, r.amount, money, formatMoney) : money === 'hypothetical' && size ? moneyPreview(r.amount, size, money, formatMoney) : '') : r && !r.ok ? r.error : '';
  return (
    <div>
      <input
        className={`field text-right tabular-nums ${bad ? 'border-red-500' : ''}`}
        inputMode="decimal"
        value={text}
        onChange={(e) => onText(e.target.value)}
        aria-label={label}
      />
      {hint && (
        <div className={`mt-0.5 whitespace-nowrap text-right text-[11px] ${r && !r.ok ? 'text-red-400' : 'text-zinc-500'}`} data-testid="total-stake-preview">
          {hint}
        </div>
      )}
    </div>
  );
}
