'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { CopyFromBet } from '@/components/CopyFromBet';
import { OutcomeTable } from '@/components/OutcomeTable';
import { copyPng } from '@/components/copyAsImage';
import { drawPng, PICTURE_COPIED } from '@/components/picture';
import { useHiddenLadder, useOpenLadder } from '@/components/useOpenLadder';
import { betLabel, newDutchDraft } from '@/lib/dutch';
import { copiedText, editLine, INITIAL_TOOL, loadTool, saveTool, toolWithDutch, withCopied, type ToolState } from '@/lib/dutchCopy';
import { dutchForLadder } from '@/lib/ladderDutch';
import { DUTCH_PLAYING, playingDutch } from '@/lib/ladderLegs';
import { startingSeeds } from '@/lib/ladderSeed';
import { tidyText } from '@/lib/tidy';
import { combinedOdds, dutch, DUTCH_START_STAKE, formatAmerican, outcomeTable, solveTarget, type DutchError } from '@/lib/dutching';
import { formatBRL, formatMoney, formatOdds, MONEY_SYMBOL, ODDS_FORMAT_LABEL, ODDS_FORMATS, parseOdds, type OddsFormat } from '@/lib/money';
import { previewText, readStake, startStakeText } from '@/lib/units';
import { sharedUsed, showsLegs, splitCalc, type LegText, type SplitText } from '@/lib/splits';
import { formatPercent } from '@/lib/stats';
import { lineNav, type NavBox } from '@/lib/lineNav';
import { RESULT_LABEL } from '@/lib/types';
import { chainSummary, isLadder, tierOf } from '@/lib/rollover';

const blank = (id: number, format: OddsFormat = 'auto'): SplitText => ({
  id,
  name: '',
  odds: '',
  format,
});
const blankLeg = (id: number): LegText => ({
  id,
  name: '',
  odds: '',
  format: 'auto',
});
const nextId = (xs: { id: number }[] | undefined) => Math.max(0, ...(xs ?? []).map((x) => x.id)) + 1;

const ERROR_TEXT: Record<DutchError, string> = {
  stake: 'Enter a total stake above zero.',
  'too-few': 'Enter odds for at least two selections.',
  odds: 'Every odds value must be readable and above 1.00 as decimal odds.',
};

const noSubscribe = () => () => {};

export default function BettingToolPage() {
  // render only in the browser, so the tool can start from localStorage without a server/client mismatch
  const inBrowser = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return inBrowser ? (
    <Suspense fallback={null}>
      <ToolFor />
    </Suspense>
  ) : null;
}

/** Opened for another ladder it starts from what was saved, which a copy may just have written (BT-198). */
function ToolFor() {
  return <Tool key={useSearchParams().get('rollover') ?? ''} />;
}

const ROW_GRID = 'grid grid-cols-[minmax(0,1fr)_7rem_7.5rem_2rem] gap-2';

/** What "Clear all" leaves: no selections or shared legs; the total stake and rounding are kept. */
const cleared = (s: ToolState): ToolState => ({ ...INITIAL_TOOL, stake: s.stake, step: s.step, mode: s.mode, target: s.target, targetFormat: s.targetFormat });

function Tool() {
  const { defaults, openDutch, units, bets, loaded, notify, names, waitingLadders, ladderAdds, dutchNotes } = useApp();
  const openLadder = useOpenLadder();
  const hiddenLadder = useHiddenLadder();
  const router = useRouter();
  // BT-54: ?rollover=<id> dutches an open shot's whole banked payout as its next leg
  const rolloverId = useSearchParams().get('rollover');
  const chain = rolloverId ? bets.filter((b) => b.rolloverId === rolloverId) : [];
  const shotNow = chain.length ? chainSummary(chain, bets) : null;
  // BT-186: or a ladder: its first bet, its next rung, or the rung being played
  const onLadder = rolloverId ? dutchForLadder(chain, startingSeeds(waitingLadders, bets).find((x) => x.id === rolloverId), ladderAdds.get(rolloverId)) : null;
  const ro = !rolloverId
    ? null
    : onLadder
      ? { id: rolloverId, banked: onLadder.stake, odds: 1, money: onLadder.money }
      : shotNow?.outcome === 'open' && !isLadder(chain)
        ? { id: rolloverId, banked: shotNow.banked, odds: shotNow.odds, money: chain[0]!.money }
        : null;
  const rung = onLadder?.rung;
  const [s, setS] = useState<ToolState>(loadTool);
  useEffect(() => saveTool(s), [s]);
  // BT-198: what was copied counts for the ladder it was copied for only
  const copied = onLadder && s.copied?.ladder === rolloverId ? s.copied : undefined;
  // BT-9: after a dutch is logged the tool clears; this keeps what it held, for "Undo clear". Shown while the tool is
  // still exactly as it was cleared (any edit hides it) and for 8 s at most.
  const [logged, setLogged] = useState<{ count: number; stake: number; before: ToolState; after: ToolState } | null>(null);
  useEffect(() => {
    if (!logged) return;
    const t = setTimeout(() => setLogged(null), 8000);
    return () => clearTimeout(t);
  }, [logged]);
  const showLogged = logged && s === logged.after ? logged : null;

  const setRow = (id: number, patch: Partial<SplitText>) =>
    setS((x) => ({
      ...x,
      rows: x.rows.map((r) => (r.id === id ? editLine(r, patch) : r)),
    }));
  const addRow = () => setS((x) => ({ ...x, rows: [...x.rows, blank(nextId(x.rows))] }));
  const removeRow = (id: number) =>
    setS((x) => ({
      ...x,
      rows: x.rows.length > 2 ? x.rows.filter((r) => r.id !== id) : x.rows.map((r) => (r.id === id ? blank(r.id, r.format) : r)),
    }));
  const setLegs = (id: number, f: (legs: LegText[]) => LegText[]) =>
    setS((x) => ({
      ...x,
      rows: x.rows.map((r) => (r.id === id ? { ...r, legs: f(r.legs ?? []) } : r)),
    }));
  const setShared = (f: (legs: LegText[]) => LegText[]) => setS((x) => ({ ...x, shared: f(x.shared ?? []) }));

  const calcs = new Map(s.rows.map((r) => [r.id, splitCalc(r, s.shared)]));
  // splits with nothing typed in their odds are left out; anything typed must be valid
  const used = s.rows.filter((r) => calcs.get(r.id)!.used);
  // unrounded decimal odds (a combination split's total odds): the maths and the logged bets use these
  const ownOdds = used.map((r) => calcs.get(r.id)!.odds);
  // BT-186: on the rung being played, every split has that rung's legs too
  const oddsValues = rung ? ownOdds.map((o) => Math.round(o * rung.odds * 100) / 100) : ownOdds;
  // BT-38: the total stake can be typed in units ("2u" at the unit size of the money the dutch is logged in; "H$2u")
  // BT-115: untouched, it is one unit of that money
  const money = ro ? ro.money : defaults.money;
  const stakeText = s.stake ?? startStakeText(money, units.unitSizes, DUTCH_START_STAKE);
  const typed = ro ? null : readStake(stakeText, money, units.unitSizes);
  const stake = ro ? ro.banked : typed?.ok ? typed.amount : NaN;
  const fmt = (n: number, signed = false) => formatMoney(n, typed?.money ?? money, signed);
  const unitHint = typed && (!typed.ok ? { ok: false, text: typed.error } : typed.units != null ? { ok: true, text: previewText(typed.units, typed.amount, typed.money, formatMoney) } : null);
  const result = dutch(stake, oddsValues, ro ? 0.01 : s.step);
  const byId = new Map(used.map((r, i) => [r.id, i]));
  const ok = 'error' in result ? null : result;

  /** What a split is called: its legs joined with " + " when it is a combination. */
  const splitName = (r: SplitText) => {
    const n = s.rows.indexOf(r) + 1;
    const c = calcs.get(r.id)!;
    if (!c.combo) return r.name.trim() || `Selection ${n}`;
    return c.legs.map((l, k) => l.name || (k === 0 ? `Selection ${n}` : `Leg ${k + 1}`)).join(' + ');
  };

  // ---- BT-40: target odds mode ----
  const mode = s.mode ?? 'dutch';
  // the split being solved: the first one with nothing typed in its odds (other empty ones are left out)
  const missing = mode === 'target' ? s.rows.find((r) => !calcs.get(r.id)!.used) : undefined;
  const targetP = parseOdds(s.target ?? '', s.targetFormat ?? 'auto');
  const solve = mode === 'target' && missing && targetP ? solveTarget(ownOdds, targetP.decimal) : null;
  const solved = solve?.ok ? solve : null;
  const foundP = solved && (s.found ?? '').trim() ? parseOdds(s.found!, 'auto') : null;
  /** Odds per split in row order, the solved split filled in with `missingOdds`. */
  const withMissing = (missingOdds: number) => s.rows.flatMap((r) => (r === missing ? [missingOdds] : byId.has(r.id) ? [ownOdds[byId.get(r.id)!]!] : []));
  const targetRows = missing ? s.rows.filter((r) => r === missing || byId.has(r.id)) : [];
  const targetMessage = (() => {
    if (mode !== 'target') return null;
    if (!(s.target ?? '').trim()) return 'Enter the combined odds you want.';
    if (!targetP) return 'Cannot read the target odds.';
    if (!missing) return 'Leave one selection’s odds empty: that is the split the tool solves.';
    if (!solve || solve.ok) return null;
    if (solve.error === 'too-high') return `Not possible: with these odds the combined odds can only go up to ${formatOdds(solve.limit, 2)}. Any target below ${formatOdds(solve.limit, 2)} works.`;
    if (solve.error === 'known') return 'Enter the odds of at least one other split; every odds value must be readable and above 1.00.';
    return 'The target must be above 1.00 as decimal odds.';
  })();
  /** Hand-off: the found odds (or the needed odds) go into the solved split and the tool switches to the dutch. */
  const useInDutch = () => {
    if (!solved || !missing) return;
    const text = foundP ? s.found!.trim() : formatOdds(solved.needed, 2);
    const combo = calcs.get(missing.id)!.combo;
    setS((x) => ({
      ...x,
      mode: 'dutch',
      found: '',
      rows: x.rows.map((r) => (r.id !== missing.id ? r : combo ? { ...r, total: text } : { ...r, odds: text, format: 'auto' })),
    }));
  };

  const sharedCount = sharedUsed(s.shared).length;
  const outcomes = ok ? outcomeTable(stake, ok.stakes, oddsValues, sharedCount > 0 || !!rung) : [];

  const logAsBets = () => {
    if (!ok) return;
    const before = s;
    // the split's own legs; its shared legs (the last `sharedCount` of a combination's legs) go to the draft once
    const legName = (name: string, k: number, n: number) => name || (k === 0 ? `Selection ${n}` : `Leg ${k + 1}`);
    const first = used[0] ? calcs.get(used[0].id)! : null;
    const sharedLegs = first?.combo ? first.legs.slice(first.legs.length - sharedCount).map((l, k) => ({ selection: l.name || `Shared leg ${k + 1}`, odds: l.odds })) : [];
    const draft = newDutchDraft(
        used.map((r, i) => {
          const c = calcs.get(r.id)!;
          const n = s.rows.indexOf(r) + 1;
          const own = c.combo ? c.legs.slice(0, c.legs.length - sharedCount) : c.legs;
          return {
            selection: splitName(r),
            odds: oddsValues[i]!,
            stake: ok.stakes[i]!,
            legs: own.map((l, k) => ({ selection: legName(l.name, k, n), odds: c.combo ? l.odds : ownOdds[i]! })),
          };
        }),
        { ...defaults, money: typed?.money ?? money },
        undefined,
        sharedLegs,
      );
    const own = used.map((r) => {
      const c = calcs.get(r.id)!;
      return { split: r.split, legs: c.combo ? c.legs.slice(0, c.legs.length - sharedCount) : c.legs };
    });
    const filled = copied ? withCopied(draft, copied, own, first?.combo ? first.legs.slice(first.legs.length - sharedCount) : [], !!rung) : draft;
    openDutch(
      ro && onLadder
        ? { ...filled, rolloverId: ro.id, ladder: onLadder.ladder, source: onLadder.source, rung, rows: filled.rows.map((r, i) => (i === 0 && !r.book && onLadder.book ? { ...r, book: onLadder.book } : r)) }
        : ro ? { ...draft, rolloverId: ro.id } : { ...draft, stakeText },
      (made) => {
        // BT-115: the next dutch starts at 1u again (Clear all keeps a typed stake, BT-9)
        const after = { ...cleared(before), stake: undefined };
        setS(after);
        if (ro && onLadder) {
          // a new ladder in a money the switch hides says so
          if (onLadder.kind === 'first') hiddenLadder(made[0]!);
          return openLadder(ro.id);
        }
        // BT-54: back to the shot, its new leg selected
        if (ro) return router.push(`/?sel=${encodeURIComponent(`rollover:${ro.id}`)}`);
        setLogged({ count: made.length, stake: made.reduce((t, b) => t + b.stake, 0), before, after });
      },
    );
  };

  const shared = s.shared ?? [];

  /** The results side, on screen and in the picture (BT-122). */
  const resultView =
    mode === 'target' ? (
      <>{targetMessage || !solved || !missing ? (
              <p className="py-10 text-center text-sm text-zinc-500" role={solve && !solve.ok ? 'alert' : undefined} data-testid="target-message">
                {targetMessage ?? 'Enter the odds of the other splits.'}
              </p>
            ) : (
              <TargetResult
                needed={solved.needed}
                target={solved.target}
                found={foundP?.decimal ?? null}
                stake={stake}
                step={s.step}
                rows={targetRows.map((r) => ({ id: r.id, name: splitName(r), solved: r === missing }))}
                odds={withMissing(foundP?.decimal ?? solved.needed)}
              />
            )}</>
    ) : (
      <>{!ok ? (
            <p className="py-10 text-center text-sm text-zinc-500" data-testid="dutch-error">
              {ERROR_TEXT[(result as { error: DutchError }).error]}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                <Tile label="Every selection returns" testId="dutch-return" sub={ok.maxReturn > ok.minReturn ? `up to ${fmt(ok.maxReturn)}` : undefined}>
                  {fmt(ok.minReturn)}
                </Tile>
                <Tile label="Profit if 1 wins" testId="dutch-profit" sub={ok.maxProfit > ok.minProfit ? `up to ${fmt(ok.maxProfit, true)}` : undefined}>
                  <span className={ok.minProfit > 0 ? 'text-emerald-400' : ok.minProfit < 0 ? 'text-red-400' : ''}>{fmt(ok.minProfit, true)}</span>
                </Tile>
                <Tile label="Combined odds" testId="dutch-odds" sub={`book ${formatPercent(ok.book)}`}>
                  {formatOdds(ok.combinedOdds, 2)}
                </Tile>
              </div>
              {ok.book >= 1 && (
                <p role="alert" className="rounded-md border border-red-800 bg-red-950 p-3 text-sm text-red-300">
                  These odds add up to {formatPercent(ok.book)}, which is 100% or more: you lose money whichever selection wins.
                </p>
              )}
              <table className="w-full text-sm" aria-label="Stake per selection">
                <thead>
                  <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                    <th className="py-2 pr-3 font-medium">Selection</th>
                    <th className="px-3 py-2 text-right font-medium">Odds</th>
                    <th className="px-3 py-2 text-right font-medium">Stake</th>
                    <th className="px-3 py-2 text-right font-medium">Share</th>
                    <th className="py-2 pl-3 text-right font-medium">Returns</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r) => {
                    const i = byId.get(r.id);
                    if (i == null) return null;
                    return (
                      <tr key={r.id} className="border-b border-zinc-900" data-testid="dutch-row">
                        <td className="py-2 pr-3 text-zinc-100">{splitName(r)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatOdds(oddsValues[i])}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-white" data-testid="dutch-stake">
                          {fmt(ok.stakes[i]!)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-zinc-400">{formatPercent(ok.stakes[i]! / stake)}</td>
                        <td className="py-2 pl-3 text-right tabular-nums" data-testid="dutch-row-return">
                          {fmt(ok.returns[i]!)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-xs text-zinc-500">Lower odds get more of the stake. Rounding can make returns differ by a few centavos.</p>
              <div className="border-t border-zinc-800 pt-4">
                <OutcomeTable rows={outcomes} />
              </div>
            </>
          )}</>
    );

  // ---- BT-122: "Copy picture": the filled-in selections and the results side as one PNG ----
  const [copying, setCopying] = useState(false);
  const canPicture = used.length > 0;
  const pictureRows = s.rows.filter((r) => calcs.get(r.id)!.used || r === missing);
  const copyPicture = async () => {
    if (copying || !canPicture) return;
    const selections: PictureSelection[] = pictureRows.map((r) => {
      const c = calcs.get(r.id)!;
      const n = s.rows.indexOf(r) + 1;
      const needs = r === missing ? (solved ? `needs ${formatOdds(solved.needed, 2)}` : 'solving') : null;
      const legs = (r.legs ?? []).filter((l) => l.name.trim() || l.odds.trim());
      return {
        name: r.name.trim() || `Selection ${n}`,
        odds: !c.combo && needs ? needs : shownOdds(r.odds, r.format),
        legs: legs.map((l, k) => ({ name: l.name.trim() || `Leg ${k + 2}`, odds: shownOdds(l.odds, l.format) })),
        total: c.combo ? (needs ?? `${Number.isFinite(c.odds) ? formatOdds(c.odds, 2) : '?'}${c.estimated ? ' (estimated)' : ''}`) : undefined,
      };
    });
    const sharedShown = sharedUsed(s.shared).map((l, k) => ({ name: l.name.trim() || `Shared leg ${k + 1}`, odds: shownOdds(l.odds, l.format) }));
    const stakeLine = Number.isFinite(stake) && stake > 0 ? `Total stake ${fmt(stake)}` : null;
    setCopying(true);
    try {
      await copyPng(() =>
        drawPng(
          <ToolPicture title={mode === 'target' ? `Target odds${targetP ? ` ${formatOdds(targetP.decimal, 2)}` : ''}` : 'Dutch'} stake={stakeLine} shared={sharedShown} selections={selections}>
            {resultView}
          </ToolPicture>,
        ),
      );
      notify(PICTURE_COPIED);
    } catch (e) {
      notify(`Could not copy the picture: ${(e as Error).message}`, 'error');
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Betting Tool</h1>
        <p className="text-sm text-zinc-400">
          Dutching: split a total stake across several selections so every one returns the same amount. Odds in any format: decimal, American (+220), fractional (5/2), Hong Kong, Indonesian, Malay or
          probability (40%). A selection can be a combination: add legs to it, or a shared leg that is part of every selection.
        </p>
      </div>

      {showLogged && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-emerald-800 bg-emerald-950 px-4 py-2 text-sm text-emerald-200" data-testid="dutch-logged">
          <span>
            Dutch logged: {showLogged.count} bets, {fmt(showLogged.stake)}
          </span>
          <span className="text-emerald-700">·</span>
          <Link href="/" className="underline hover:text-white">
            View in Bets
          </Link>
          <span className="text-emerald-700">·</span>
          <button
            className="underline hover:text-white"
            onClick={() => {
              setS(showLogged.before);
              setLogged(null);
            }}
          >
            Undo clear
          </button>
        </div>
      )}

      {rolloverId &&
        loaded &&
        (ro ? (
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-sky-800 bg-sky-950/60 px-4 py-2 text-sm text-sky-200" data-testid="rollover-mode">
            {onLadder ? (
              <span>
                {rung ? (
                  <>
                    Ladder rung: these selections go on the rung being played, {tidyText(rung.betText || betLabel(rung), names)} @ {formatOdds(rung.odds, 2)}. Its stake, <b>{fmt(ro.banked)}</b>, is split across them, and each one has that rung&apos;s legs too.
                  </>
                ) : (
                  <>
                    Ladder rung: all that rides, <b>{fmt(ro.banked)}</b>, is split across these selections{onLadder.kind === 'first' ? ' as its first rung' : ''}.
                  </>
                )}
              </span>
            ) : (
            <span>
              Rollover leg: the whole banked payout, <b>{fmt(ro.banked)}</b>, is split across these selections. Shot so far @ {formatOdds(ro.odds, 2)}
              {ok && (
                <>
                  {' '}
                  → with this dutch @ <b data-testid="rollover-mode-odds">{formatOdds(ro.odds * ok.combinedOdds, 2)}</b>
                  {tierOf(ro.odds * ok.combinedOdds) ? ` (${tierOf(ro.odds * ok.combinedOdds)})` : ''}
                </>
              )}
            </span>
            )}
            <Link href="/betting-tool" className="underline hover:text-white">
              Cancel
            </Link>
          </div>
        ) : (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 rounded-md border border-amber-700 bg-amber-950/60 px-4 py-2 text-sm text-amber-200" data-testid="rollover-mode-closed">
            <span>{playingDutch(chain) ? `${DUTCH_PLAYING}. This logs a normal dutch.` : isLadder(chain) ? 'That ladder is over, so this logs a normal dutch.' : 'That shot is not open (no banked payout waiting), so this logs a normal dutch.'}</span>
            <Link href="/betting-tool" className="underline hover:text-white">
              Dismiss
            </Link>
          </div>
        ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card space-y-4 p-5">
          {onLadder && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <CopyFromBet
                ladder={rolloverId}
                dutches
                onPick={(from) => {
                  if (from.kind !== 'dutch') return false;
                  setS((x) => toolWithDutch(x, from, dutchNotes[from.dutch], rolloverId!));
                  return true;
                }}
              />
              {copied && (
                <span className="min-w-0 flex-1 text-xs text-zinc-400 [overflow-wrap:anywhere]" data-testid="tool-copied">
                  Copied from <b className="text-zinc-200">{copied.name}</b>. Its games, labels and notes{copied.results ? ', and its results,' : ''} come with it: the next window shows them, to change as you like.{' '}
                  {copied.before && (
                    <button type="button" className="underline hover:text-white" title="Put back what was here before" onClick={() => setS(copied.before!)}>
                      Undo copy
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
          <div className="flex gap-1 rounded-md border border-zinc-800 p-1 text-sm" role="group" aria-label="Betting Tool mode">
            {(['dutch', 'target'] as const).map((m) => (
              <button
                key={m}
                className={`flex-1 rounded px-3 py-1 ${mode === m ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'}`}
                aria-pressed={mode === m}
                onClick={() => setS((x) => ({ ...x, mode: m }))}
                title={m === 'target' ? 'Type the odds you have and the combined odds you want: the tool tells you what the missing split needs' : 'Split a total stake across selections'}
              >
                {m === 'dutch' ? 'Dutch' : 'Target odds'}
              </button>
            ))}
          </div>
          {mode === 'target' && (
            <div className="space-y-1">
              <div className={ROW_GRID}>
                <span className="self-center text-sm text-zinc-300">Target combined odds</span>
                <input
                  className={`field tabular-nums ${(s.target ?? '').trim() && !targetP ? 'border-red-500' : ''}`}
                  value={s.target ?? ''}
                  placeholder="1.60"
                  onChange={(e) => setS((x) => ({ ...x, target: e.target.value }))}
                  aria-label="Target combined odds"
                />
                <select className="field" value={s.targetFormat ?? 'auto'} onChange={(e) => setS((x) => ({ ...x, targetFormat: e.target.value as OddsFormat }))} aria-label="Target odds format">
                  {ODDS_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {ODDS_FORMAT_LABEL[f]}
                    </option>
                  ))}
                </select>
              </div>
              {targetP && !targetP.plain && <p className="pl-1 text-xs text-zinc-400">= {formatOdds(targetP.decimal)} decimal · {targetP.label}</p>}
              <p className="text-xs text-zinc-500">Leave one selection’s odds empty: the tool works out what it needs. The total stake is optional.</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Label text={onLadder ? 'Total stake (all that rides)' : ro ? 'Total stake (the banked payout)' : `Total stake (${MONEY_SYMBOL[money]})`}>
              <span className="relative flex flex-col">
                {ro ? (
                  <input className="field text-sky-200" value={fmt(ro.banked)} readOnly aria-label="Total stake" title={onLadder ? 'A ladder rung stakes all that rides' : 'A rollover leg stakes the whole banked payout'} />
                ) : (
                  <input className="field" inputMode="decimal" value={stakeText} onChange={(e) => setS((x) => ({ ...x, stake: e.target.value }))} aria-label="Total stake" title='An amount, or units: "2u"' />
                )}
                {unitHint && (
                  <span className={`pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 truncate rounded bg-zinc-900 px-1 text-[11px] tabular-nums ${unitHint.ok ? 'text-sky-300' : 'text-amber-300'}`} style={{ maxWidth: '90%' }} title={unitHint.text} data-testid="unit-preview">
                    {unitHint.text}
                  </span>
                )}
              </span>
            </Label>
            <Label text="Round stakes to">
              <select
                className="field"
                value={ro ? 0.01 : s.step}
                disabled={!!ro}
                onChange={(e) =>
                  setS((x) => ({
                    ...x,
                    step: Number(e.target.value) as ToolState['step'],
                  }))
                }
                aria-label="Round stakes to"
              >
                <option value={0.01}>R$ 0,01</option>
                <option value={1}>R$ 1</option>
              </select>
            </Label>
          </div>

          <div className="rounded-md border border-zinc-800 p-3" data-testid="shared-legs">
            <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
              <span>Shared legs {shared.length ? '(part of every selection)' : ''}</span>
              <button className="text-zinc-300 hover:text-white" onClick={() => setShared((l) => [...l, blankLeg(nextId(l))])}>
                + Shared leg
              </button>
            </div>
            <LineGroup className="space-y-2" add={() => setShared((l) => [...l, blankLeg(nextId(l))])}>
              {shared.map((l, k) => (
                <LegLine
                  key={l.id}
                  leg={l}
                  label={`Shared leg ${k + 1}`}
                  placeholder={`Shared leg ${k + 1}`}
                  onChange={(patch) => setShared((ls) => ls.map((x) => (x.id === l.id ? editLine(x, patch) : x)))}
                  copied={!!copied}
                  onRemove={() => setShared((ls) => ls.filter((x) => x.id !== l.id))}
                />
              ))}
            </LineGroup>
          </div>

          <div>
            <div className={`mb-1 ${ROW_GRID} text-xs text-zinc-400`}>
              <span title={'Ends in "@4q": on that part of the game. "@4q had 26" also says what the player had coming in.'}>Selection</span>
              <span>Odds</span>
              <span>Format</span>
            </div>
            <LineGroup className="space-y-3" add={addRow}>
              {s.rows.map((r, n) => {
                const c = calcs.get(r.id)!;
                const withLegs = showsLegs(r, s.shared);
                const legs = r.legs ?? [];
                return (
                  <div key={r.id} data-testid="dutch-input-row" className={withLegs ? 'rounded-md border border-zinc-800 p-2' : ''}>
                    <LegLine
                      leg={r}
                      label={`Selection ${n + 1}`}
                      placeholder={`Selection ${n + 1}`}
                      onChange={(patch) => setRow(r.id, patch)}
                      copied={!!copied}
                      onRemove={() => removeRow(r.id)}
                      removeTitle={s.rows.length > 2 ? 'Remove' : 'Clear'}
                      removeLabel={`Remove selection ${n + 1}`}
                    />
                    {legs.map((l, k) => (
                      <div key={l.id} className="mt-2 pl-4">
                        <LegLine
                          leg={l}
                          label={`Selection ${n + 1} leg ${k + 2}`}
                          placeholder={`Leg ${k + 2}`}
                          onChange={(patch) => setLegs(r.id, (ls) => ls.map((x) => (x.id === l.id ? editLine(x, patch) : x)))}
                          copied={!!copied}
                          onRemove={() => setLegs(r.id, (ls) => ls.filter((x) => x.id !== l.id))}
                        />
                      </div>
                    ))}
                    {r === missing && (
                      <div className="mt-2 rounded-md border border-sky-900 bg-sky-950/40 p-2 text-sm" data-testid="target-missing">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-sky-300">Solving this split</span>
                          {solved && (
                            <span className="tabular-nums text-zinc-200">
                              needs <b>{formatOdds(solved.needed, 2)}</b> ({formatAmerican(solved.needed)})
                            </span>
                          )}
                        </div>
                        {solved && (
                          <label className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                            <span className="shrink-0">What I found</span>
                            <input
                              className={`field w-28 py-0.5 tabular-nums ${(s.found ?? '').trim() && !foundP ? 'border-red-500' : ''}`}
                              value={s.found ?? ''}
                              placeholder={formatOdds(solved.needed, 2)}
                              onChange={(e) => setS((x) => ({ ...x, found: e.target.value }))}
                              aria-label="What I found odds"
                            />
                            {foundP && !foundP.plain && <span>= {formatOdds(foundP.decimal)}</span>}
                            {(s.found ?? '').trim() && !foundP && <span className="text-red-400">Cannot read these odds</span>}
                          </label>
                        )}
                      </div>
                    )}
                    {withLegs && shared.length > 0 && <p className="mt-1 pl-4 text-xs text-zinc-500">+ shared: {shared.map((l, k) => l.name.trim() || `Shared leg ${k + 1}`).join(', ')}</p>}
                    <div className="mt-1 flex items-center gap-3 pl-1 text-xs">
                      <button className="text-zinc-400 hover:text-white" onClick={() => setLegs(r.id, (ls) => [...ls, blankLeg(nextId(ls))])} aria-label={`Add leg to selection ${n + 1}`}>
                        + leg
                      </button>
                      {withLegs && c.combo && (c.used || r.name.trim() !== '') && (
                        <TotalOdds row={r} n={n} estimate={c.estimate} estimated={c.estimated} onChange={(total) => setRow(r.id, { total })} />
                      )}
                    </div>
                  </div>
                );
              })}
            </LineGroup>
          </div>

          <div className="flex gap-2">
            <button className="btn" onClick={addRow}>
              + Add selection
            </button>
            <button className="btn" onClick={() => setS(cleared(s))}>
              Clear all
            </button>
            <button
              className="btn"
              disabled={!canPicture || copying}
              onClick={() => void copyPicture()}
              title={canPicture ? 'Copy the selections and the results as one picture' : 'Nothing to copy yet: type the odds of a selection'}
              data-testid="copy-picture"
            >
              {copying ? 'Copying…' : 'Copy picture'}
            </button>
            {mode === 'target' ? (
              <button className="btn btn-primary ml-auto" disabled={!solved} onClick={useInDutch} title={solved ? 'Fill the dutch calculator with these splits and odds (what you found, or the needed odds)' : 'Needs a solved target'}>
                Use in dutch
              </button>
            ) : (
              <button className="btn btn-primary ml-auto" disabled={!ok} onClick={logAsBets} title={ok ? (onLadder ? 'Save the selections as one dutch: a rung of the ladder' : ro ? 'Save the selections as one dutch: the next leg of the shot' : 'Save one pending bet per selection, linked as one dutch') : 'Needs a valid calculation'}>
                {onLadder ? 'Log as ladder rung' : ro ? 'Log as rollover leg' : 'Log as bets'}
              </button>
            )}
          </div>
        </section>

        {mode === 'target' ? (
          <section className="card space-y-4 p-5" data-testid="target-result">
            {resultView}
          </section>
        ) : (
          <section className="card space-y-4 p-5" data-testid="dutch-result">
            {resultView}
          </section>
        )}
      </div>
    </div>
  );
}

/** Odds as typed, with the decimal they read as when typed in another format ("+220 = 3.20"). */
function shownOdds(text: string, format: OddsFormat | undefined): string {
  const t = text.trim();
  const p = t ? parseOdds(t, format ?? 'auto') : null;
  return !p || p.plain ? t : `${t} = ${formatOdds(p.decimal)}`;
}

interface PictureLeg {
  name: string;
  odds: string;
}
interface PictureSelection extends PictureLeg {
  legs: PictureLeg[];
  /** A combination's total odds, with "(estimated)" when it is the legs multiplied. */
  total?: string;
}

/** BT-122: what "Copy picture" draws: the filled-in selections beside the results side, on the app's background. */
function ToolPicture({ title, stake, shared, selections, children }: { title: string; stake: string | null; shared: PictureLeg[]; selections: PictureSelection[]; children: ReactNode }) {
  return (
    <div className="grid w-[960px] grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 p-6 text-zinc-100" style={{ background: 'var(--background)', fontFamily: 'var(--font-geist-sans), system-ui, sans-serif' }} data-testid="tool-picture">
      <div className="space-y-3">
        <div>
          <div className="text-lg font-bold">{title}</div>
          {stake && <div className="text-sm tabular-nums text-zinc-400">{stake}</div>}
        </div>
        {shared.length > 0 && (
          <div className="rounded-md border border-zinc-800 p-2 text-sm">
            <div className="text-xs text-zinc-400">Shared legs (part of every selection)</div>
            {shared.map((l, k) => (
              <PictureLine key={k} leg={l} />
            ))}
          </div>
        )}
        <div className="space-y-2">
          {selections.map((r, k) => (
            <div key={k} className="rounded-md border border-zinc-800 p-2 text-sm" data-testid="picture-selection">
              <PictureLine leg={r} strong />
              {r.legs.map((l, j) => (
                <div key={j} className="pl-4">
                  <PictureLine leg={l} />
                </div>
              ))}
              {r.total && (
                <div className="mt-1 flex justify-between text-xs text-zinc-400">
                  <span>Total odds</span>
                  <span className="tabular-nums">{r.total}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="card space-y-4 p-5">{children}</div>
    </div>
  );
}

function PictureLine({ leg, strong }: { leg: PictureLeg; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? 'font-medium text-zinc-100' : 'text-zinc-300'}>{leg.name}</span>
      <span className="shrink-0 tabular-nums text-zinc-200">{leg.odds}</span>
    </div>
  );
}

/** BT-40: the needed odds; with a total stake, the stake per split and the equal return; with "what I found", the
 *  real combined odds next to the target and the stakes for those real odds. `odds` is per row, solved one filled. */
function TargetResult(props: { needed: number; target: number; found: number | null; stake: number; step: 0.01 | 1; rows: { id: number; name: string; solved: boolean }[]; odds: number[] }) {
  const { needed, target, found, odds } = props;
  const real = found != null ? combinedOdds(odds) : null;
  const d = props.stake > 0 ? dutch(props.stake, odds, props.step) : null;
  const split = d && !('error' in d) ? d : null;
  const diff = real == null ? 0 : real - target;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Tile label="Missing split needs" testId="target-needed" sub="decimal · American">
          {formatOdds(needed, 2)} <span className="text-base font-semibold text-zinc-400">{formatAmerican(needed)}</span>
        </Tile>
        <Tile label={real == null ? 'Target combined odds' : 'Real combined odds'} testId="target-combined" sub={real == null ? undefined : `target ${formatOdds(target, 2)}`}>
          {real == null ? (
            formatOdds(target, 2)
          ) : (
            <>
              {formatOdds(real, 2)}{' '}
              <span className={`text-sm font-semibold ${Math.abs(diff) < 0.005 ? 'text-zinc-400' : diff > 0 ? 'text-emerald-400' : 'text-amber-300'}`} data-testid="target-vs">
                {Math.abs(diff) < 0.005 ? 'on target' : diff > 0 ? `above by ${formatOdds(diff, 2)}` : `below by ${formatOdds(-diff, 2)}`}
              </span>
            </>
          )}
        </Tile>
        {split && (
          <Tile label="Every split returns" testId="target-return" sub="± a few centavos of rounding">
            {formatBRL(Math.round(props.stake * combinedOdds(odds) * 100) / 100)}
          </Tile>
        )}
      </div>
      {split ? (
        <table className="w-full text-sm" aria-label="Stake per split">
          <thead>
            <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
              <th className="py-2 pr-3 font-medium">Selection</th>
              <th className="px-3 py-2 text-right font-medium">Odds</th>
              <th className="px-3 py-2 text-right font-medium">Stake</th>
              <th className="px-3 py-2 text-right font-medium">Share</th>
              <th className="py-2 pl-3 text-right font-medium">Returns</th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, i) => (
              <tr key={r.id} className="border-b border-zinc-900" data-testid="target-row">
                <td className="py-2 pr-3 text-zinc-100">
                  {r.name}
                  {r.solved && <span className="ml-2 text-xs text-sky-300">{found != null ? 'found' : 'needed'}</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatOdds(odds[i], 2)}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums text-white" data-testid="target-stake">
                  {formatBRL(split.stakes[i]!)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-400">{formatPercent(split.stakes[i]! / props.stake)}</td>
                <td className="py-2 pl-3 text-right tabular-nums">{formatBRL(split.returns[i]!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-xs text-zinc-500">Type a total stake to see the stake per split and what each returns.</p>
      )}
    </>
  );
}

/**
 * BT-103: a group of lines (shared legs, or the selections with their legs); Enter on its last line adds one.
 * Keyboard moves between the name / odds boxes (`data-nav-line`, boxes `data-nav`).
 * Enter never submits anything here; Tab is left alone.
 */
function LineGroup({ add, className, children }: { add(): void; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pending = useRef<NavBox | null>(null);
  const box = (line: Element | undefined, b: NavBox) => line?.querySelector<HTMLInputElement>(`[data-nav="${b}"]`);
  useEffect(() => {
    if (!pending.current || !ref.current) return;
    const lines = ref.current.querySelectorAll('[data-nav-line]');
    box(lines[lines.length - 1], pending.current)?.focus();
    pending.current = null;
  });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.target as HTMLInputElement;
    const which = el.dataset?.nav as NavBox | undefined;
    if (!which || !ref.current || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const lines = [...ref.current.querySelectorAll('[data-nav-line]')];
    const here = el.closest('[data-nav-line]');
    const line = here ? lines.indexOf(here) : -1;
    if (line < 0) return;
    const collapsed = el.selectionStart === el.selectionEnd;
    const to = lineNav({
      key: e.key,
      box: which,
      line,
      lines: lines.length,
      nameEmpty: (box(here!, 'name')?.value ?? '').trim() === '',
      atStart: collapsed && el.selectionStart === 0,
      atEnd: collapsed && el.selectionEnd === el.value.length,
    });
    if (e.key === 'Enter') e.preventDefault();
    if (!to) return;
    e.preventDefault();
    if ('add' in to) {
      pending.current = to.box;
      add();
    } else {
      const next = box(lines[to.line], to.box);
      next?.focus();
      if (e.key === 'ArrowLeft') next?.setSelectionRange(next.value.length, next.value.length);
      if (e.key === 'ArrowRight') next?.setSelectionRange(0, 0);
    }
  };
  return (
    <div ref={ref} className={className} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

/** One name + odds + format line (a selection, one of its legs, or a shared leg), with the converted odds under it. */
function LegLine(props: { copied?: boolean; leg: LegText; label: string; placeholder: string; onChange(patch: Partial<LegText>): void; onRemove(): void; removeTitle?: string; removeLabel?: string }) {
  const { leg: r, label } = props;
  const p = parseOdds(r.odds, r.format ?? 'auto');
  const typed = r.odds.trim() !== '';
  const from = props.copied ? copiedText(r.copy, (x) => RESULT_LABEL[x]) : '';
  return (
    <div data-nav-line>
      <div className={ROW_GRID}>
        <input className="field" data-nav="name" value={r.name} placeholder={props.placeholder} onChange={(e) => props.onChange({ name: e.target.value })} aria-label={`${label} name`} />
        <input
          className={`field tabular-nums ${typed && !p ? 'border-red-500' : ''}`}
          data-nav="odds"
          value={r.odds}
          placeholder="2.10"
          onChange={(e) => props.onChange({ odds: e.target.value })}
          aria-label={`${label} odds`}
          aria-invalid={typed && !p}
        />
        <select className="field" value={r.format ?? 'auto'} onChange={(e) => props.onChange({ format: e.target.value as OddsFormat })} aria-label={`${label} format`}>
          {ODDS_FORMATS.map((f) => (
            <option key={f} value={f}>
              {ODDS_FORMAT_LABEL[f]}
            </option>
          ))}
        </select>
        <button className="btn justify-center px-0 text-zinc-500" onClick={props.onRemove} aria-label={props.removeLabel ?? `Remove ${label.toLowerCase()}`} title={props.removeTitle ?? 'Remove'}>
          ×
        </button>
      </div>
      {typed && (!p || !p.plain) && (
        <p className={`mt-0.5 pl-1 text-xs ${p ? 'text-zinc-400' : 'text-red-400'}`} data-testid="odds-converted">
          {p ? (
            <>
              = {formatOdds(p.decimal)} decimal · {p.label}
            </>
          ) : (
            'Cannot read these odds'
          )}
        </p>
      )}
      {from && (
        <p className="mt-0.5 pl-1 text-xs text-zinc-500" data-testid="copied-line">
          {from}
        </p>
      )}
    </div>
  );
}

/** A combination split's total odds: the product of its legs until the book's real price is typed over it. */
function TotalOdds({ row, n, estimate, estimated, onChange }: { row: SplitText; n: number; estimate: number | null; estimated: boolean; onChange(total: string | undefined): void }) {
  const est = estimate == null ? '' : formatOdds(estimate);
  const typed = (row.total ?? '').trim();
  const p = typed ? parseOdds(typed, 'auto') : null;
  return (
    <span className="ml-auto flex items-center gap-2">
      <span className="text-zinc-400">Total odds</span>
      <input
        className={`field w-24 py-0.5 tabular-nums ${typed && !p ? 'border-red-500' : ''}`}
        value={row.total ?? est}
        placeholder={est || 'total'}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`Selection ${n + 1} total odds`}
        aria-invalid={!!typed && !p}
      />
      {estimated ? (
        <span className="text-amber-300" data-testid="total-estimated" title="The legs' odds multiplied. Type the book's real price for the combination over it.">
          {estimate == null ? 'needs every leg’s odds, or type the total' : 'estimated'}
        </span>
      ) : (
        <>
          {p && !p.plain && <span className="text-zinc-400">= {formatOdds(p.decimal)}</span>}
          {typed && !p && <span className="text-red-400">Cannot read these odds</span>}
          <button className="text-zinc-500 hover:text-white" onClick={() => onChange(undefined)} title="Back to the estimate (legs multiplied)" aria-label={`Selection ${n + 1} use estimated total`}>
            ↺
          </button>
        </>
      )}
    </span>
  );
}

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{text}</span>
      {children}
    </label>
  );
}

function Tile({ label, sub, testId, children }: { label: string; sub?: string; testId: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-800 p-4" data-testid={testId}>
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums" data-testid={`${testId}-value`}>
        {children}
      </div>
      {sub && <div className="mt-0.5 text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}
