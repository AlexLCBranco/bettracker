import { angleBlocks, isSmallSample, type AngleRow } from '@/lib/analytics';
import type { DateRange } from '@/lib/period';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { LadderEnds } from './LadderEnds';
import { CopyPicture } from './CopyPicture';
import { OnlyTag } from './OnlySituation';
import { SMALL_TITLE, SmallMark } from './SmallSample';

const PAD = ['pr-3 font-semibold text-zinc-100', 'pl-6 pr-3 text-zinc-300', 'pl-12 pr-3 text-zinc-400'];
const tone = (n: number) => (n === 0 ? 'text-zinc-400' : n > 0 ? 'text-emerald-400' : 'text-red-400');

/** BT-185: Analytics' "Angle bets": what each choice of the whiteboard's Angle card made, and whether the reason held. Not drawn without one. */
export function AngleBets({ bets, range, fmt }: { bets: Bet[]; range: DateRange; fmt(n: number, signed?: boolean): string }) {
  const blocks = angleBlocks(bets, range);
  if (!blocks.length) return null;
  return (
    <section className="card p-5" data-testid="angle-bets">
      <CopyPicture what="Angle bets" />
      <h2 className="font-semibold">
        Angle bets
        <OnlyTag />
      </h2>
      <p className="mb-2 text-sm text-zinc-400">
        Bets placed from an Angle card, by what you chose and whether the reason held. &quot;Both&quot; is two bets, and its net is the two together. A rollover, ladder or dutch counts once, by how it ended.
      </p>
      <table className="w-full max-w-3xl table-fixed text-sm" aria-label="Angle bets">
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
            <th className="w-[40%] py-2 pr-3 font-medium">Choice</th>
            <th className="px-3 py-2 text-right font-medium">Bets</th>
            <th className="px-3 py-2 text-right font-medium">Won–lost</th>
            <th className="px-3 py-2 text-right font-medium" title="Won / (won + lost)">
              Win rate
            </th>
            <th className="py-2 pl-3 text-right font-medium" title="Settled bets only">
              Net
            </th>
          </tr>
        </thead>
        {blocks.map((b) => (
          <tbody key={b.key} data-testid="angle-sport">
            <tr>
              <th scope="rowgroup" colSpan={5} className="pb-1 pt-4 text-left text-sm font-semibold text-white">
                {b.label}
              </th>
            </tr>
            {b.rows.map((r) => (
              <Line key={r.key} r={r} fmt={fmt} />
            ))}
          </tbody>
        ))}
      </table>
    </section>
  );
}

function Line({ r, fmt }: { r: AngleRow; fmt(n: number, signed?: boolean): string }) {
  // BT-65: too few to read as a finding
  const small = isSmallSample(r);
  return (
    <tr className={`border-b border-zinc-900 ${small ? 'opacity-60' : ''}`} title={small ? SMALL_TITLE : undefined} data-testid="angle-row" data-row={r.key}>
      <td className={`py-1.5 ${PAD[r.depth]}`}>
        {r.label}
        <LadderEnds ends={r.ends} className="ml-2 text-xs font-normal" />
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">
        {r.bets}
        {r.pending > 0 && (
          <span className="ml-1 text-xs text-zinc-500" title={`${r.pending} pending`}>
            ({r.pending}p)
          </span>
        )}
        {small && <SmallMark />}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">
        {r.wins}–{r.losses}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">{formatPercent(r.winRate)}</td>
      <td className={`py-1.5 pl-3 text-right tabular-nums ${small ? 'text-zinc-400' : tone(r.profit)}`}>{fmt(r.profit, true)}</td>
    </tr>
  );
}
