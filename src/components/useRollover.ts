'use client';

// BT-29: bank a won bet, add the next bet to an open shot, close it. Each is one step of the page's undo (Z).
// BT-35: ladders: start one from a won bet, add the next rung, take the money, set the goal.
import { useState } from 'react';
import { todayISO } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { asLegs, legsOnRung, playingDutch, playingRung, rungAfter, type JoinPlan, type NewLeg } from '@/lib/ladderLegs';
import { formatMoney, formatOdds } from '@/lib/money';
import { withAdded } from '@/lib/ladderAdds';
import { addsFor as addsOf } from '@/lib/ladderSeed';
import { goalDefault } from '@/lib/ladderGoal';
import { ladderSource } from '@/lib/ladderStart';
import { canBank, canBeRungOne, payoutOf, canStartLadder, chainLegs, chainOrder, chainSummary, detachPlan, isLadder, ladderOf, newRolloverId, ridesOn } from '@/lib/rollover';
import { pickForm } from '@/lib/planForm';
import { placedText, plannedOf, splitPlan, toPlay, withPlanned } from '@/lib/ladderPlan';
import type { Bet, BetInput, Ladder, Money, PlannedPick } from '@/lib/types';
import { useApp } from './AppProvider';
import { useHiddenLadder } from './useOpenLadder';
import type { Settler } from './useSettle';

export interface Rollover {
  /** Every bet of the chain `b` is in (just `b` when it is in none). */
  chainOf(b: Bet): Bet[];
  canBank(b: Bet): boolean;
  bank(b: Bet): void;
  /** Adds the next bet of an open shot, or the next rung of an open ladder; `odds` prefills its odds (BT-49). A ladder still playing opens its "add a leg" box. */
  addLeg(chain: Bet[], odds?: number, picks?: PlannedPick[]): void;
  close(chain: Bet[]): void;
  canStartLadder(b: Bet): boolean;
  /** The ladder whose "add a leg" box is open, and closing it. */
  legFor: string | null;
  closeLeg(): void;
  /** The planned pick in that box; null when the leg is typed from nothing. */
  legPick: PlannedPick | null;
  /** One more leg on the rung being played (BT-187: or the legs of a combination copied): same stake, the odds multiply. With `legPick`, it leaves the plan. */
  putLeg(chain: Bet[], legs: NewLeg[]): void;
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
  /** Takes a bet out of its ladder or rollover: it stays, as a plain bet. */
  detach(b: Bet): void;
}

export function useRollover(settle: Settler): Rollover {
  const { bets, create, update, remove, openNew, notify, undoGroup, units, appSettings, defaults, ladderAdds } = useApp();
  const hidden = useHiddenLadder();
  const [legFor, setLegFor] = useState<string | null>(null);
  const [legPick, setLegPick] = useState<PlannedPick | null>(null);
  // BT-188: a ladder started with one click, no box to type a goal in
  const startGoal = (money: Money) => ({ goalRungs: null, goalAmount: goalDefault(appSettings.goalUnits, money, units.unitSizes) });
  const save = (id: string, patch: Partial<Bet>) => void update(id, patch).catch(() => undefined);
  const chainOf = (b: Bet) => (b.rolloverId ? bets.filter((x) => x.rolloverId === b.rolloverId) : [b]);
  // BT-180: what the next rung of a ladder carries of the money put into it: what is in it, and what waited for this rung
  const addsFor = (chain: Bet[]) => addsOf(chain, ladderAdds.get(chain[0]!.rolloverId ?? '') ?? []);
  const self: Rollover = {
    chainOf,
    canBank: (b) => canBank(b, chainOf(b), bets),
    bank(b) {
      if (!canBank(b, chainOf(b), bets)) return notify('Only a won or positive cash-out bet, or a rollover that is up overall and still under 1.80 (not bonus money, not a ladder rung), can be banked', 'error');
      const before = { rolloverId: b.rolloverId, banked: b.banked };
      const id = b.rolloverId ?? newRolloverId();
      save(b.id, { rolloverId: id, banked: true });
      settle.record(`rollover:${id}`, `Banked for rollover: ${formatMoney(payoutOf(b), b.money)}`, () => save(b.id, before));
    },
    addLeg(chain, odds, picks = []) {
      const s = chainSummary(chain, bets);
      const ladder = isLadder(chain);
      if (playingRung(chain) || playingDutch(chain)) {
        setLegPick(picks[0] ?? null);
        return setLegFor(chain[0]!.rolloverId);
      }
      if (s.outcome !== 'open') return notify(ladder ? 'The next rung comes once this one has won' : 'Add a leg to an open shot: bank a won bet first', 'error');
      const first = s.bets[0]!;
      const id = first.rolloverId!;
      const rest = plannedOf(chain).filter((p) => !picks.some((x) => x.id === p.id));
      const planned = picks.length ? pickForm(picks, defaults.sport) : {};
      openNew(
        { book: s.bets.at(-1)!.book, ...planned, ...(odds != null ? { odds: String(odds) } : {}) },
        {
          rolloverId: id,
          stake: s.banked,
          // a won bonus rung pays its winnings as real money
          money: s.bankedMoney,
          ladder: ladder ? withAdded(withPlanned({ ...ladderOf(chain), taken: false }, rest), addsFor(chain)) : undefined,
          more: s.waits,
          picked: picks.length > 0,
          source: ladderSource(chain),
          shot: ladder ? undefined : { odds: s.odds, banked: s.banked, stake: s.stake, unitSize: first.unitSize ?? units.unitSizes[first.money] },
          onSaved: (bet) => {
            const held = picks.length ? chain.filter((b) => b.ladder) : [];
            for (const b of held) save(b.id, { ladder: withPlanned(b.ladder!, rest) });
            settle.record(`rollover:${id}`, `${ladder ? 'Rung' : 'Leg'} added: ${formatMoney(bet.stake, bet.money)} @ ${formatOdds(bet.odds)} ${bet.betText || betLabel(bet)}`, () => {
              void remove(bet.id, false);
              for (const b of held) save(b.id, { ladder: b.ladder });
            });
            if (picks.length > 1) notify(placedText(picks.length, rest));
          },
        },
      );
    },
    close(chain) {
      const ordered = chainOrder(chain);
      const last = ordered.at(-1)!;
      if (isLadder(ordered)) return notify('A ladder ends when a rung loses or with its Take button', 'error');
      // BT-54: a dutch leg is banked by whichever of its splits was used
      const marked = chainLegs(ordered).at(-1)!.filter((b) => b.banked);
      if (!marked.length) return;
      if (ordered.some((b) => b.result === 'pending')) return notify('Settle its pending bet first', 'error');
      // a shot of one bet goes back to being a plain won bet
      const alone = ordered.length === 1;
      for (const b of marked) save(b.id, alone ? { rolloverId: null, banked: false } : { banked: false });
      settle.record(alone ? `bet:${last.id}` : `rollover:${last.rolloverId}`, alone ? `Closed: a plain ${last.result === 'won' ? 'won' : 'cashed-out'} bet again` : 'Shot closed', () =>
        marked.forEach((b) => save(b.id, { rolloverId: b.rolloverId, banked: true })),
      );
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
        onStarted: () => Promise.all(held.map((b) => update(b.id, { ladder: withPlanned(b.ladder!, settled) }, {}).catch(() => undefined))),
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
      const on = legsOnRung(chain, ready.map((p) => ({ selection: p.selection, odds: p.odds!, sport, date: p.date })));
      if (!on.ok) return notify(on.error, 'error');
      const patchOf = (b: Bet) => on.patches.find((p) => p.id === b.id)?.patch;
      void undoGroup(`Planned picks placed: ${ready.map((p) => p.selection).join(', ')}`, `rollover:${rung.rolloverId}`, async () => {
        await Promise.all(chain.filter((b) => b.ladder).map((b) => update(b.id, { ...patchOf(b), ladder: withPlanned(b.ladder!, waiting) }, {}).catch(() => undefined)));
      });
      // the box was asking for the odds of one of them
      if (legPick) {
        setLegPick(null);
        setLegFor(null);
      }
      notify(placedText(ready.length, waiting));
    },
    putLeg(chain, legs) {
      const on = legsOnRung(chain, legs);
      if (!on.ok) return notify(on.error, 'error');
      const patchOf = (b: Bet) => on.patches.find((p) => p.id === b.id)?.patch;
      const added = legs.length > 1 ? 'Legs added' : 'Leg added';
      const label = `${added}: ${legs.map((l) => `${l.selection} @ ${formatOdds(l.odds, 2)}`).join(', ')}`;
      const key = `rollover:${chain[0]!.rolloverId}`;
      if (legPick) {
        const rest = plannedOf(chain).filter((p) => p.id !== legPick.id);
        void undoGroup(label, key, async () => {
          await Promise.all(chain.filter((b) => b.ladder).map((b) => update(b.id, { ...patchOf(b), ladder: withPlanned(b.ladder!, rest) }, {}).catch(() => undefined)));
        });
        setLegPick(null);
        setLegFor(null);
      } else if (on.patches.length === 1) void update(on.patches[0]!.id, on.patches[0]!.patch, { label, key }).catch(() => undefined);
      else void undoGroup(label, key, () => Promise.all(on.patches.map((p) => update(p.id, p.patch, {}).catch(() => undefined))));
      notify(`${added}: ${legs.map((l) => l.selection).join(', ')} · now @ ${formatOdds(rungAfter(chain, on.patches).odds, 2)}`);
    },
    async join(plan, stake = plan.stake, goal = startGoal(plan.money)) {
      const id = plan.chain?.[0]!.rolloverId ?? newRolloverId();
      const key = `rollover:${id}`;
      const n = plan.gone.length;
      const label = plan.kind === 'start' ? `Ladder started: ${plan.legs} ${plan.legs === 1 ? 'leg' : 'legs'} @ ${formatOdds(plan.odds, 2)}` : plan.kind === 'rung' ? `${n} ${n === 1 ? 'bet' : 'bets'} added to the ladder: now @ ${formatOdds(plan.odds, 2)}` : `Rung added: ${formatMoney(plan.stake, plan.money)} @ ${formatOdds(plan.odds, 2)}`;
      await undoGroup(label, key, async () => {
        try {
          if (plan.patches) await Promise.all(plan.patches.map((p) => update(p.id, p.patch, {})));
          else if (plan.into) await update(plan.into.id, { ...plan.patch, ...(plan.kind === 'start' ? { stake, rolloverId: id, ladder: { ...plan.patch.ladder!, ...goal } } : {}) }, {});
          else {
            const { id: _i, createdAt: _c, updatedAt: _u, pictures: _p, ...bet } = plan.gone[0]!;
            void [_i, _c, _u, _p];
            // BT-170: a copy keeps which bets it was made from
            const start = plan.kind === 'start' ? { stake, ladder: { ...plan.patch.ladder!, ...goal, ...(plan.keep ? { from: plan.gone.map((b) => b.id) } : {}) } } : {};
            // BT-180: the next rung takes the money that waited for it
            const next = plan.kind === 'next' ? { ladder: withAdded(plan.patch.ladder!, addsFor(plan.chain!)) } : {};
            const copied = plan.keep ? { placedDate: todayISO(), labelLink: '', labelWhy: '' } : {};
            await create({ ...bet, ...plan.patch, ...copied, ...start, ...next, unitSize: units.unitSizes[plan.money], rolloverId: id, banked: false, wouldHave: null, source: plan.chain ? ladderSource(plan.chain) : null } as BetInput, {});
          }
        } catch (e) {
          // nothing was put together: the bets stay
          return notify((e as Error).message, 'error');
        }
        // all at once: the table redraws when its first row goes, which would lose a leg being typed
        if (!plan.keep) await Promise.all(plan.gone.map((b) => remove(b.id, {})));
        notify(label);
        // the money filter may hide it
        if (plan.kind === 'start') hidden({ ...plan.gone[0]!, ...plan.into, money: plan.money, rolloverId: id, ladder: plan.patch.ladder ?? null });
      });
    },
    startLadder(b, goal = startGoal(b.money), next = false) {
      if (!canBeRungOne(b)) return notify('A ladder starts from a bet pending, won or cashed out in profit (not in a dutch or a rollover)', 'error');
      const pending = b.result === 'pending';
      const id = newRolloverId();
      // BT-170: started from a win: that bet
      const ladder = { ...goal, taken: false, ...(pending ? {} : { from: [b.id] }) };
      const rides = ridesOn(b);
      save(b.id, { rolloverId: id, ladder, ...(b.bankOnWin ? { bankOnWin: false } : {}) });
      settle.record(`rollover:${id}`, pending ? `Ladder started: ${formatMoney(b.stake, b.money)} on rung 1` : `Ladder started: ${formatMoney(rides.amount, rides.money)} rides on the next rung`, () => save(b.id, { rolloverId: null, ladder: null, ...(b.bankOnWin ? { bankOnWin: true } : {}) }));
      if (pending) hidden({ ...b, rolloverId: id, ladder });
      if (next && !pending) self.addLeg([{ ...b, rolloverId: id, ladder }]);
    },
    take(chain) {
      const s = chainSummary(chain);
      if (s.outcome !== 'open' || !isLadder(chain)) return;
      const last = s.bets.at(-1)!;
      const before = last.ladder;
      save(last.id, { ladder: { ...ladderOf(chain), taken: true } });
      settle.record(`rollover:${last.rolloverId}`, `Taken: ${formatMoney(s.banked - s.waits, s.bankedMoney)}${s.waits ? ` · the ${formatMoney(s.waits, s.bankedMoney)} added since waits on its own again` : ''}`, () => save(last.id, { ladder: before }));
    },
    detach(b) {
      const chain = chainOf(b);
      const plan = detachPlan(chain, b);
      if (!plan.length) return;
      const before = plan.map((c) => ({ id: c.id, patch: Object.fromEntries(Object.keys(c.patch).map((k) => [k, chain.find((x) => x.id === c.id)![k as keyof Bet] ?? null])) as Partial<Bet> }));
      for (const c of plan) save(c.id, c.patch);
      settle.record(`bet:${b.id}`, `Taken out of the ${isLadder(chain) ? 'ladder' : 'rollover'}: ${b.betText || betLabel(b) || 'bet'}`, () => before.forEach((c) => save(c.id, c.patch)));
    },
    setGoal(chain, goal) {
      const before = chain.map((b) => ({ id: b.id, ladder: b.ladder }));
      for (const b of chain) if (b.ladder) save(b.id, { ladder: { ...b.ladder, ...goal } });
      settle.record(`rollover:${chain[0]!.rolloverId}`, goal.goalRungs == null && goal.goalAmount == null ? 'Ladder goal removed' : 'Ladder goal set', () => before.forEach((x) => save(x.id, { ladder: x.ladder })));
    },
  };
  return self;
}
