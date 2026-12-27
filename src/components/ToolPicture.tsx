import type { ToolPictureData } from '@/lib/toolPicture';
import { OutcomeTable } from './OutcomeTable';

/** The picture's width, in CSS pixels and (drawn at 1×) in the PNG: a paste then has the size it is meant to be read at. */
const PICTURE_WIDTH = 760;

const TONE = { up: 'text-emerald-400', down: 'text-red-400' };

/** BT-258: what "Copy picture" draws: one column, no text under 14px, nothing cut. */
export function ToolPicture({ title, facts, boxes, rows, note, outcomes, money }: ToolPictureData) {
  const amounts = rows.some((r) => r.amounts);
  const num = 'whitespace-nowrap py-1.5 pl-4 text-right tabular-nums';
  return (
    <div className="space-y-2.5 p-3 text-[14px] leading-5 text-zinc-100 [overflow-wrap:anywhere]" style={{ width: PICTURE_WIDTH, background: 'var(--background)', fontFamily: 'var(--font-geist-sans), system-ui, sans-serif' }} data-testid="tool-picture">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[18px] font-bold leading-6">{title}</span>
        {facts.map((f) => (
          <span key={f} className="tabular-nums text-zinc-300">
            {f}
          </span>
        ))}
      </div>
      {boxes.length > 0 && (
        <div className="flex gap-2">
          {boxes.map((b) => (
            <div key={b.label} className="min-w-0 flex-1 rounded-md border border-zinc-700 px-2.5 py-1.5">
              <div className="text-zinc-400">{b.label}</div>
              <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                <span className={`whitespace-nowrap text-[20px] font-bold leading-7 ${b.tone ? TONE[b.tone] : ''}`}>{b.value}</span>
                {b.sub && <span className="whitespace-nowrap text-zinc-400">{b.sub}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
      <table className="w-full" aria-label="Stake per selection">
        <thead>
          <tr className="border-b border-zinc-700 text-left text-zinc-400">
            <th className="py-1 font-medium">Selection</th>
            {['Odds', ...(amounts ? ['Stake', 'Share', 'Returns'] : [])].map((h) => (
              <th key={h} className="whitespace-nowrap py-1 pl-4 text-right font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-zinc-800" data-testid="picture-selection">
              <td className="py-1.5 font-medium">
                {r.name}
                {r.mark && <span className="ml-2 font-normal text-sky-300">{r.mark}</span>}
              </td>
              <td className={num}>{r.odds}</td>
              {r.amounts && (
                <>
                  <td className={`${num} font-semibold text-white`}>{r.amounts.stake}</td>
                  <td className={`${num} text-zinc-400`}>{r.amounts.share}</td>
                  <td className={num}>{r.amounts.returns}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className="text-amber-300">{note}</p>}
      {outcomes.length > 0 && <OutcomeTable rows={outcomes} money={money} look="picture" />}
    </div>
  );
}
