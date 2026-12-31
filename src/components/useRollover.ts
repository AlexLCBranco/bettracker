'use client';

// BT-29: bank a won bet, add the next bet to an open shot, close it. Each is one step of the page's undo (Z).
// BT-35: ladders: start one from a won bet, add the next rung, take the money, set the goal.
import { useState } from 'react';
import { todayISO } from '@/lib/dates';
import { tied } from '@/lib/twice';
import { betLabel } from '@/lib/dutch';
import { asLegs, legsOnRung, playingDutch, playingRung, rungAfter, type JoinPlan, type NewLeg } from '@/lib/ladderLegs';
import { dutchTexts } from '@/lib/dutchNotes';
import { formatMoney, formatOdds } from '@/lib/money';
import { withAdded } from '@/lib/ladderAdds';
import { addsFor as addsOf } from '@/lib/ladderSeed';
import { goalDefault } from '@/lib/ladderGoal';
import { ladderSource } from '@/lib/ladderStart';
import { canCancel, cancelPlan } from '@/lib/ladderCancel';
import { startedFrom } from '@/lib/ladderFrom';
import { canBank, canBeRungOne, payoutOf, canStartLadder, chainLegs, chainOrder, chainSummary, detachPlan, isLadder, ladderOf, newRolloverId, ridesOn } from '@/lib/rollover';
import { pickForm } from '@/lib/planForm';
import { placedText, plannedOf, planNote, splitPlan, toPlay, withPlanned } from '@/lib/ladderPlan';
import type { Bet, BetInput, Ladder, Money, PlannedPick } from '@/lib/types';
import type { BetForm } from '@/lib/form';
import { useApp, type Carried, type RolloverAdd } from './AppProvider';
import { useHiddenLadder } from './useOpenLadder';
import type { Settler } from './useSettle';
import { useTwice } from './useTwice';

export interface Rollover {
  /** Every bet of the chain `b` is in (just `b` when it is in none). */
  chainOf(b: Bet): Bet[];
  canBank(b: Bet): boolean;
  bank(b: Bet): void;
  /** Adds the next bet of an open shot, or the next rung of an open ladder; `odds` prefills its odds (BT-49). A ladder still playing opens its "add a leg" box. */
  addLeg(chain: Bet[], odds?: number, picks?: PlannedPick[], typed?: { form: Partial<BetForm>; carried: Carried }): void;
  /** BT-260: the same next bet on several open shots, typed once: a bet of its own on each, one undo step. */
  addToMany(chains: Bet[][], odds: number): void;
  /** BT-338: what a bet typed already needs to be the next bet of these open shots, one or several. Null: he closed the question, or none is waiting any more (said). */
  closerFor(chains: Bet[][]): Promise<RolloverAdd | null>;
  /** BT-241: the next rung as the bet window has it, for the one typed on the Ladders page. */
  nextRung(chain: Bet[]): RolloverAdd;
  /** The same as it is saved: with the planned picks on it, and on its twin when he says so (BT-212); null = he closed that question. */
  placeRung(chain: Bet[], picks: PlannedPick[]): Promise<RolloverAdd | null>;
  close(chain: Bet[]): void;
  canStartLadder(b: Bet): boolean;
  /** The ladder whose "add a leg" box is open, and closing it. */
  legFor: string | null;
  closeLeg(): void;
  /** The planned pick in that box; null when the leg is typed from nothing. */
  legPick: PlannedPick | null;
  /** One more leg on the rung being played (BT-187: or the legs of a combination copied): same stake, the odds multiply. False: nothing was added. With `legPick`, it leaves the plan. */
  putLeg(chain: Bet[], legs: NewLeg[]): Promise<boolean>;
  /** The ladder's planned picks; one undo step. */
  setPlanned(chain: Bet[], planned: PlannedPick[], label: string): void;
  /** A planned pick goes on the ladder, its odds still his to confirm: a leg of the rung being played, else the next rung. */
  placePlanned(chain: Bet[], pick: PlannedPick): void;
  /** A ladder that is over: a planned pick is the first bet of a new one (same start, money and goal, his to change), and the rest of the plan goes with it. */
  startFromPlan(chain: Bet[], picks: PlannedPick[]): void;
  /** BT-141: every planned pick with odds goes on the same rung: legs of the one being played (at once), else the bet form for the next rung or for a new ladder. */
  placeAll(chain: Bet[]): void;
  /** Puts logged bets, or a copy of their picks, together as a ladder or on one (src/lib/ladderLegs.ts); one undo step. `stake`: a new ladder's. */
  join(plan: Extract<JoinPlan, { ok: true }>, stake?: number, goal?: Pick<Ladder, 'goalRungs' | 'goalAmount'>): Promise<void>;
  /** Makes a won (or pending) bet rung 1 of a ladder; `next`: and opens the form for rung 2. */
  startLadder(b: Bet, goal?: Pick<Ladder, 'goalRungs' | 'goalAmount'>, next?: boolean): void;
  /** Closes an open ladder as won at the amount banked. */
  take(chain: Bet[]): void;
  setGoal(chain: Bet[], goal: Pick<Ladder, 'goalRungs' | 'goalAmount'>): void;
  /** BT-264: undoes a ladder that never got going (`canCancel`): its bets stay, as plain bets. */
  cancelLadder(chain: Bet[]): void;
  /** Takes a bet out of its ladder or rollover: it stays, as a plain bet. */
  detach(b: Bet): void;
}

export function useRollover(settle: Settler): Rollover {
  const { bets, createMany, update, remove, openNew, notify, undoGroup, units, appSettings, defaults, ladderAdds, askBoth, ladderSeeds, changeLadderSeeds, savePlannedBet, batches, dutchNotes, saveDutchNote, names } = useApp();
  // BT-212: a row that is two identical bets
  const twice = useTwice();
  const hidden = useHiddenLadder();
  const [legFor, setLegFor] = useState<string | null>(null);
  const [legPick, setLegPick] = useState<PlannedPick | null>(null);
  // BT-188: a ladder started with one click, no box to type a goal in
  const startGoal = (money: Money) => ({ goalRungs: null, goalAmount: goalDefault(appSettings.goalUnits, money, units.unitSizes) });
  const save = (id: string, patch: Partial<Bet>) => void update(id, patch).catch(() => undefined);
  const chainOf = (b: Bet) => (b.rolloverId ? bets.filter((x) => x.rolloverId === b.rolloverId) : [b]);
  // BT-180: what the next rung of a ladder carries of the money put into it: what is in it, and what waited for this rung
  const addsFor = (chain: Bet[]) => addsOf(chain, ladderAdds.get(chain[0]!.rolloverId ?? '') ?? []);
  /** The form for a shot's next bet or a ladder's next rung; BT-212: on its twin too, or on this one alone. */
  const legAdd = (chain: Bet[], to: { twins: Bet[] | null; one: boolean }, picks: PlannedPick[] = []): RolloverAdd => {
    const s = chainSummary(chain, bets);
    const ladder = isLadder(chain);
    const first = s.bets[0]!;
    const id = first.rolloverId!;
    const rest = plannedOf(chain).filter((p) => !picks.some((x) => x.id === p.id));
    const ladderFor = (own: Bet[]) => (ladder ? withAdded(withPlanned({ ...ladderOf(own), taken: false }, rest), addsFor(own)) : undefined);
    return {
        rolloverId: id,
        stake: s.banked,
        // a won bonus rung pays its winnings as real money
        money: s.bankedMoney,
        ladder: ladderFor(chain),
        twin: to.twins ? { rolloverId: to.twins[0]!.rolloverId!, ladder: ladderFor(to.twins), source: ladderSource(to.twins) } : undefined,
        more: s.waits,
        picked: picks.length > 0,
        source: ladderSource(chain),
        name: s.bets.at(-1)!.betText || betLabel(s.bets.at(-1)!),
        book: s.bets.at(-1)!.book,
        shot: ladder ? undefined : { odds: s.odds, banked: s.banked, stake: s.stake, unitSize: first.unitSize ?? units.unitSizes[first.money] },
        onSaved: (bet, twin) => {
          const held = picks.length ? chain.filter((b) => b.ladder) : [];
          for (const b of held) save(b.id, { ladder: withPlanned(b.ladder!, rest) });
          const said = `${ladder ? 'Rung' : 'Leg'} added: ${formatMoney(bet.stake, bet.money)} @ ${formatOdds(bet.odds)} ${bet.betText || betLabel(bet)}`;
          const record = () =>
            settle.record(`rollover:${id}`, said, () => {
              void remove(bet.id, false);
              if (twin) void remove(twin.id, false);
              for (const b of held) save(b.id, { ladder: b.ladder });
            });
          if (to.one)
            void undoGroup(said, `rollover:${id}`, async () => {
              record();
              await twice.apart(chain);
            });
          else record();
          if (picks.length > 1) notify(placedText(picks.length, rest));
        },
    };
  };
  /** BT-291: the why of picks placed next to a dutch goes on the dutch, when it has no Pre note. */
  const noteOnDutch = async (chain: Bet[], added: { selection: string; why?: string }[]) => {
    const id = playingDutch(chain)?.[0]?.dutchId;
    const note = planNote(added, true);
    if (id && note && !dutchTexts(dutchNotes[id]).preAnalysis.trim()) await saveDutchNote(id, { preAnalysis: note });
  };
  const openLeg = (chain: Bet[], to: { twins: Bet[] | null; one: boolean }, odds?: number, picks: PlannedPick[] = [], typed?: { form: Partial<BetForm>; carried: Carried }) =>
    openNew(
      { book: chainOrder(chain).at(-1)!.book, ...(picks.length ? pickForm(picks, defaults.sport) : {}), ...(odds != null ? { odds: String(odds) } : {}), ...typed?.form },
      legAdd(chain, to, picks),
      undefined,
      undefined,
      undefined,
      typed?.carried,
    );
  /** One bet for all of these open shots: what the first needs, the others in `also`. */
  const manyAdd = (chains: Bet[][]): RolloverAdd | null => {
    const open = chains.filter((c) => c.length && !isLadder(c) && chainSummary(c, bets).outcome === 'open');
    if (open.length < chains.length) notify(open.length ? `${chains.length - open.length} of the ticked bets ${chains.length - open.length === 1 ? 'is' : 'are'} not waiting for a bet any more` : 'None of the ticked bets is waiting for a bet any more', 'error');
    if (!open.length) return null;
    // which ones was ticked: one of two identical shots is not asked about, and the two are not tied after it (BT-212)
    const [first, ...also] = open.map((c) => legAdd(c, { twins: null, one: !!twice.twins(c) }));
    return { ...first!, also };
  };
  const detachOne = (b: Bet) => {
    const chain = chainOf(b);
    const plan = detachPlan(chain, b);
    const before = plan.map((c) => ({ id: c.id, patch: Object.fromEntries(Object.keys(c.patch).map((k) => [k, chain.find((x) => x.id === c.id)![k as keyof Bet] ?? null])) as Partial<Bet> }));
    for (const c of plan) save(c.id, c.patch);
    settle.record(`bet:${b.id}`, `Taken out of the ${isLadder(chain) ? 'ladder' : 'rollover'}: ${b.betText || betLabel(b) || 'bet'}`, () => before.forEach((c) => save(c.id, c.patch)));
  };
  const self: Rollover = {
    chainOf,
    canBank: (b) => canBank(b, chainOf(b), bets),
    bank(b) {
      if (!canBank(b, chainOf(b), bets)) return notify('Only a won or positive cash-out bet, or a rollover that is up overall and still under 1.80 (not bonus money, not a ladder rung), can be banked', 'error');
      void twice.each('Bank', [b], ([x]) => {
        const before = { rolloverId: x!.rolloverId, banked: x!.banked };
        const id = x!.rolloverId ?? newRolloverId();
        save(x!.id, { rolloverId: id, banked: true });
        settle.record(`rollover:${id}`, `Banked for rollover: ${formatMoney(payoutOf(x!), x!.money)}`, () => save(x!.id, before));
      });
    },
    nextRung: (chain) => legAdd(chain, { twins: null, one: false }),
    async placeRung(chain, picks) {
      const to = await twice.ask('Next rung', chain);
      return to && legAdd(chain, to, picks);
    },
    addLeg(chain, odds, picks = [], typed) {
      const ladder = isLadder(chain);
      if (playingRung(chain) || playingDutch(chain)) {
        setLegPick(picks[0] ?? null);
        return setLegFor(chain[0]!.rolloverId);
      }
      if (chainSummary(chain, bets).outcome !== 'open') return notify(ladder ? 'The next rung comes once this one has won' : 'Add a leg to an open shot: bank a won bet first', 'error');
      void twice.ask(ladder ? 'Next rung' : 'Next leg', chain).then((to) => to && openLeg(chain, to, odds, picks, typed));
    },
    async closerFor(chains) {
      const [one] = chains;
      if (chains.length !== 1 || !one?.length || isLadder(one) || chainSummary(one, bets).outcome !== 'open') return manyAdd(chains);
      const to = await twice.ask('Next leg', one);
      return to && legAdd(one, to);
    },
    addToMany(chains, odds) {
      const add = manyAdd(chains);
      if (add) openNew({ book: add.book, odds: String(odds) }, add);
    },
    close(chain) {
      const ordered = chainOrder(chain);
      if (isLadder(ordered)) return notify('A ladder ends when a rung loses or with its Take button', 'error');
      if (!chainLegs(ordered).at(-1)!.some((b) => b.banked)) return;
      if (ordered.some((b) => b.result === 'pending')) return notify('Settle its pending bet first', 'error');
      void twice.both('Shot closed', ordered, (own) => {
        const last = own.at(-1)!;
        // BT-54: a dutch leg is banked by whichever of its splits was used
        const marked = chainLegs(own).at(-1)!.filter((b) => b.banked);
        // a shot of one bet goes back to being a plain won bet
        const alone = own.length === 1;
        for (const b of marked) save(b.id, alone ? { rolloverId: null, banked: false } : { banked: false });
        settle.record(alone ? `bet:${last.id}` : `rollover:${last.rolloverId}`, alone ? `Closed: a plain ${last.result === 'won' ? 'won' : 'cashed-out'} bet again` : 'Shot closed', () =>
          marked.forEach((b) => save(b.id, { rolloverId: b.rolloverId, banked: true })),
        );
      });
    },
    canStartLadder,
    legFor,
    legPick,
    closeLeg: () => setLegFor(null),
    startFromPlan(chain, picks) {
      const first = chainOrder(chain)[0]!;
      const held = chain.filter((b) => b.ladder);
      const { goalRungs, goalAmount } = ladderOf(chain);
      const settled = plannedOf(chain).filter((p) => p.result);
      const rest = toPlay(plannedOf(chain)).filter((p) => !picks.some((x) => x.id === p.id));
      openNew({ ...pickForm(picks, defaults.sport), stake: String(first.stake), money: first.money, book: first.book }, undefined, {
        goalRungs,
        goalAmount,
        // `planned` empty still hands over: the picks themselves leave the old ladder
        planned: rest,
        note: picks.length > 1 ? placedText(picks.length, rest) : undefined,
        // BT-212: only this ladder's plan moves on, not its twin's
        onStarted: () => Promise.all([twice.apart(chain), ...held.map((b) => update(b.id, { ladder: withPlanned(b.ladder!, settled) }, {}).catch(() => undefined))]),
      });
    },
    setPlanned(chain, planned, label) {
      const held = chain.filter((b) => b.ladder);
      for (const b of held) save(b.id, { ladder: withPlanned(b.ladder!, planned) });
      settle.record(`rollover:${chain[0]!.rolloverId}`, label, () => held.forEach((b) => save(b.id, { ladder: b.ladder })));
    },
    placePlanned(chain, pick) {
      self.addLeg(chain, undefined, [pick]);
    },
    placeAll(chain) {
      const outcome = chainSummary(chain, bets).outcome;
      const picks = plannedOf(chain);
      const { ready, waiting } = splitPlan(outcome === 'pending' || outcome === 'open' ? picks : toPlay(picks));
      if (!ready.length) return notify('Nothing placed: no planned pick has odds yet', 'error');
      const rung = playingDutch(chain)?.[0] ?? playingRung(chain);
      if (!rung) return outcome === 'open' ? self.addLeg(chain, undefined, ready) : self.startFromPlan(chain, ready);
      const sport = asLegs(rung).at(-1)!.sport;
      const on = legsOnRung(chain, ready.map((p) => ({ selection: p.selection, odds: p.odds!, sport, date: p.date, why: p.why, spot: p.spot })));
      if (!on.ok) return notify(on.error, 'error');
      const patchOf = (b: Bet) => on.patches.find((p) => p.id === b.id)?.patch;
      // BT-212: on its twin's rung too, the same as every edit
      void undoGroup(`Planned picks placed: ${ready.map((p) => p.selection).join(', ')}`, `rollover:${rung.rolloverId}`, async () => {
        await Promise.all(chain.filter((b) => b.ladder).map((b) => update(b.id, { ...patchOf(b), ladder: withPlanned(b.ladder!, waiting) }, {}).catch(() => undefined)));
        await noteOnDutch(chain, ready);
      });
      // the box was asking for the odds of one of them
      if (legPick) {
        setLegPick(null);
        setLegFor(null);
      }
      notify(placedText(ready.length, waiting));
    },
    async putLeg(chain, legs) {
      const on = legsOnRung(chain, legs);
      if (!on.ok) return (notify(on.error, 'error'), false);
      const to = await twice.ask('Add a leg', chain);
      if (!to) return false;
      const patchOf = (b: Bet) => on.patches.find((p) => p.id === b.id)?.patch;
      const added = legs.length > 1 ? 'Legs added' : 'Leg added';
      const label = `${added}: ${legs.map((l) => `${l.selection} @ ${formatOdds(l.odds, 2)}`).join(', ')}`;
      const key = `rollover:${chain[0]!.rolloverId}`;
      // both get it with the one edit (`update`), so only this one alone has anything to do first
      const first = () => (to.one ? twice.apart(chain) : null);
      if (legPick) {
        const rest = plannedOf(chain).filter((p) => p.id !== legPick.id);
        void undoGroup(label, key, async () => {
          void first();
          await Promise.all(chain.filter((b) => b.ladder).map((b) => update(b.id, { ...patchOf(b), ladder: withPlanned(b.ladder!, rest) }, {}).catch(() => undefined)));
          await noteOnDutch(chain, legs);
        });
        setLegPick(null);
        setLegFor(null);
      } else if (on.patches.length === 1 && !to.one) void update(on.patches[0]!.id, on.patches[0]!.patch, { label, key }).catch(() => undefined);
      else void undoGroup(label, key, () => Promise.all([first(), ...on.patches.map((p) => update(p.id, p.patch, {}).catch(() => undefined)), noteOnDutch(chain, legs)]));
      notify(`${added}: ${legs.map((l) => l.selection).join(', ')} · now @ ${formatOdds(rungAfter(chain, on.patches).odds, 2)}`);
      return true;
    },
    async join(plan, stake = plan.stake, goal = startGoal(plan.money)) {
      const id = plan.chain?.[0]!.rolloverId ?? newRolloverId();
      const key = `rollover:${id}`;
      const n = plan.gone.length;
      const label = plan.kind === 'start' ? `Ladder started: ${plan.legs} ${plan.legs === 1 ? 'leg' : 'legs'} @ ${formatOdds(plan.odds, 2)}` : plan.kind === 'rung' ? `${n} ${n === 1 ? 'bet' : 'bets'} added to the ladder: now @ ${formatOdds(plan.odds, 2)}` : `Rung added: ${formatMoney(plan.stake, plan.money)} @ ${formatOdds(plan.odds, 2)}`;
      // BT-212: a new ladder from bets that are all two of the same can be two ladders; a ladder that is two gets it on both
      const twinOf = (b: Bet) => twice.twins([b])?.[0];
      const chains = plan.chain && twice.twins(plan.chain);
      const twins = new Map([...(plan.into && !plan.chain ? [plan.into] : []), ...plan.gone].map((b) => [b.id, twinOf(b)]));
      const two = plan.chain ? !!chains : [...twins.values()].every((t) => t);
      const answer = two ? await askBoth(plan.kind === 'start' ? 'Start a ladder' : 'Add to the ladder') : 'one';
      if (!answer) return;
      const both = two && answer === 'both';
      await undoGroup(label, key, async () => {
        try {
          if (two && !both && plan.chain) void twice.apart(plan.chain);
          // an edit of a ladder that is two reaches both by itself
          if (plan.patches) await Promise.all(plan.patches.map((p) => update(p.id, p.patch, {})));
          else if (plan.into) {
            const rungOne = (rolloverId: string) => (plan.kind === 'start' ? { stake, rolloverId, ladder: { ...plan.patch.ladder!, ...goal } } : {});
            const other = both && !plan.chain ? twins.get(plan.into.id) : undefined;
            await Promise.all([update(plan.into.id, { ...plan.patch, ...rungOne(id) }, {}), ...(other ? [update(other.id, { ...plan.patch, ...rungOne(newRolloverId()) }, {})] : [])]);
          } else {
            const { id: _i, createdAt: _c, updatedAt: _u, pictures: _p, pair: _t, ...bet } = plan.gone[0]!;
            void [_i, _c, _u, _p, _t];
            const made = (own: Bet[] | null, rolloverId: string, from: Bet[]) => {
              // BT-170: a copy keeps which bets it was made from
              const start = plan.kind === 'start' ? { stake, ladder: { ...plan.patch.ladder!, ...goal, ...(plan.keep ? { from: from.map((b) => b.id) } : {}) } } : {};
              // BT-180: the next rung takes the money that waited for it
              const next = plan.kind === 'next' ? { ladder: withAdded({ ...plan.patch.ladder!, ...(own ? ladderOf(own) : {}), taken: false }, addsFor(own!)) } : {};
              const copied = plan.keep ? { placedDate: todayISO(), labelLink: '', labelWhy: '', labelReasons: [], labelInjury: null } : {};
              return { ...bet, ...plan.patch, ...copied, ...start, ...next, unitSize: units.unitSizes[plan.money], rolloverId, banked: false, wouldHave: null, source: own ? ladderSource(own) : null } as BetInput;
            };
            const one = made(plan.chain, id, plan.gone);
            const other = both ? made(chains, chains ? chains[0]!.rolloverId! : newRolloverId(), plan.gone.map((b) => twins.get(b.id) ?? b)) : null;
            await createMany(other ? tied(one, other) : [one], {});
          }
        } catch (e) {
          // nothing was put together: the bets stay
          return notify((e as Error).message, 'error');
        }
        // all at once: the table redraws when its first row goes, which would lose a leg being typed
        if (!plan.keep) await Promise.all([...plan.gone, ...(both ? plan.gone.flatMap((b) => twins.get(b.id) ?? []) : [])].map((b) => remove(b.id, {})));
        notify(label);
        // the money filter may hide it
        if (plan.kind === 'start') hidden({ ...plan.gone[0]!, ...plan.into, money: plan.money, rolloverId: id, ladder: plan.patch.ladder ?? null });
      });
    },
    startLadder(b, goal = startGoal(b.money), next = false) {
      if (!canBeRungOne(b)) return notify('A ladder starts from a bet pending, won or cashed out in profit (not in a dutch or a rollover)', 'error');
      const pending = b.result === 'pending';
      const rides = ridesOn(b);
      const started: Bet[] = [];
      void twice
        .each('Start a ladder', [b], ([x]) => {
          const id = newRolloverId();
          // BT-170: started from a win: that bet
          const ladder = { ...goal, taken: false, ...(pending ? {} : { from: [x!.id] }) };
          const off = x!.bankOnWin ? { bankOnWin: false } : {};
          save(x!.id, { rolloverId: id, ladder, ...off });
          settle.record(`rollover:${id}`, pending ? `Ladder started: ${formatMoney(x!.stake, x!.money)} on rung 1` : `Ladder started: ${formatMoney(rides.amount, rides.money)} rides on the next rung`, () => save(x!.id, { rolloverId: null, ladder: null, ...(x!.bankOnWin ? { bankOnWin: true } : {}) }));
          started.push({ ...x!, rolloverId: id, ladder });
        })
        .then(() => {
          if (!started.length) return;
          if (pending) hidden(started[0]!);
          if (next && !pending) openLeg([started[0]!], { twins: started[1] ? [started[1]] : null, one: false });
        });
    },
    take(chain) {
      const s = chainSummary(chain);
      if (s.outcome !== 'open' || !isLadder(chain)) return;
      const last = s.bets.at(-1)!;
      const before = last.ladder;
      save(last.id, { ladder: { ...ladderOf(chain), taken: true } });
      settle.record(`rollover:${last.rolloverId}`, `Taken: ${formatMoney(s.banked - s.waits, s.bankedMoney)}${s.waits ? ` · the ${formatMoney(s.waits, s.bankedMoney)} added since waits on its own again` : ''}`, () => save(last.id, { ladder: before }));
    },
    cancelLadder(chain) {
      if (!canCancel(chain)) return notify('Only a ladder with no bet placed yet, or whose first bet was cashed out about even, can be cancelled', 'error');
      void twice.each('Cancel the ladder', chain, (own) => {
        const plan = cancelPlan(own, ladderSeeds, todayISO(), startedFrom(own, { bets, batches, dutchNotes, names })?.name);
        return undoGroup('Ladder cancelled', `rollover:${own[0]!.rolloverId}`, async () => {
          // all at once, so its money is never seen waiting for a moment
          const writes = plan.patches.map((p) => update(p.id, p.patch, {}).catch(() => undefined));
          if (plan.gone.length) changeLadderSeeds('Ladder cancelled', [], plan.gone);
          // the picks he still meant to add stay planned, for no ladder
          for (const p of toPlay(plannedOf(own))) savePlannedBet({ ...p, createdAt: new Date().toISOString() });
          notify(own.length === 1 ? 'Ladder cancelled: its bet is a plain bet again' : 'Ladder cancelled: its bets are plain bets again');
          await Promise.all(writes);
        });
      });
    },
    detach(b) {
      if (!detachPlan(chainOf(b), b).length) return;
      void twice.both('Taken out', [b], ([x]) => detachOne(x!));
    },
    setGoal(chain, goal) {
      const before = chain.map((b) => ({ id: b.id, ladder: b.ladder }));
      for (const b of chain) if (b.ladder) save(b.id, { ladder: { ...b.ladder, ...goal } });
      settle.record(`rollover:${chain[0]!.rolloverId}`, goal.goalRungs == null && goal.goalAmount == null ? 'Ladder goal removed' : 'Ladder goal set', () => before.forEach((x) => save(x.id, { ladder: x.ladder })));
    },
  };
  return self;
}
