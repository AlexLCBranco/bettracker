// BT-258: what the Betting Tool's copied picture says, and that it says each selection once.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToolPicture } from '@/components/ToolPicture';
import { dutch, outcomeTable, type DutchResult } from '@/lib/dutching';
import { toolPicture, type ToolPictureInput } from '@/lib/toolPicture';

const odds = [3, 1.8];
const result = dutch(100, odds) as DutchResult;
const input = (x: Partial<ToolPictureInput> = {}): ToolPictureInput => ({
  stake: 100,
  money: 'hypothetical',
  rows: [
    { name: 'Celtics ML', odds: 3 },
    { name: 'Lakers ML', odds: 1.8 },
  ],
  result,
  outcomes: outcomeTable(100, result.stakes, odds),
  ...x,
});
const plain = (s: string) => s.replace(/\s/g, ' ');
const times = (text: string, what: string) => text.split(what).length - 1;

describe('toolPicture', () => {
  it('a dutch of two: heading, three boxes, each selection once', () => {
    const p = toolPicture(input());
    expect(p.title).toBe('Dutch');
    expect(p.facts.map(plain)).toEqual(['Total stake H$ 100,00', '@ 1.13']);
    expect(p.boxes.map((b) => b.label)).toEqual(['Every selection returns', 'Profit if 1 wins', 'Combined odds']);
    expect(p.boxes[1]!.tone).toBe('up');
    expect(p.rows).toHaveLength(2);
    expect(plain(p.rows[0]!.amounts!.stake)).toBe('H$ 37,50');
    expect(p.outcomes).toHaveLength(3);
  });

  it('drawn: no selection twice, no notes line, both tables', () => {
    const html = renderToStaticMarkup(createElement(ToolPicture, toolPicture(input())));
    expect(times(html, 'Celtics ML')).toBe(1);
    expect(times(html, 'Lakers ML')).toBe(1);
    expect(html).not.toContain('Lower odds get more');
    expect(html).not.toMatch(/text-xs|text-sm|truncate/);
    expect(times(html, '<table')).toBe(2);
  });

  it('BT-259: an H$ dutch has no R$ anywhere, a real one has', () => {
    const html = (money: ToolPictureInput['money']) => renderToStaticMarkup(createElement(ToolPicture, toolPicture(input({ money }))));
    expect(html('hypothetical')).not.toContain('R$');
    expect(html('real')).not.toContain('H$');
    expect(html('real')).toContain('R$');
  });

  it('says the name and the rung', () => {
    expect(toolPicture(input({ name: 'Sunday dutch', rung: { n: 2, ladder: 'Road to 20u' } }))).toMatchObject({ title: 'Sunday dutch', facts: [expect.anything(), '@ 1.13', 'rung 2 of Road to 20u'] });
    expect(toolPicture(input({ rung: { n: 1 } })).facts.at(-1)).toBe('rung 1 of the ladder');
  });

  it('nothing worked out: the selections with their odds, and why', () => {
    const p = toolPicture(input({ stake: NaN, result: null, why: 'Enter a total stake.', outcomes: [] }));
    expect(p).toMatchObject({ facts: [], boxes: [], note: 'Enter a total stake.' });
    expect(p.rows.map((r) => [r.odds, r.amounts])).toEqual([['3.00', undefined], ['1.80', undefined]]);
  });

  it('odds that lose whichever wins say so', () => {
    const bad = dutch(100, [1.5, 1.5]) as DutchResult;
    const p = toolPicture(input({ result: bad }));
    expect(p.note).toContain('you lose money whichever selection wins');
    expect(p.boxes[1]!.tone).toBe('down');
  });

  it('target odds: what the missing split needs, marked in its row', () => {
    const p = toolPicture(input({ rows: [{ name: 'A', odds: 3 }, { name: 'B', odds: 3, mark: 'needed' }], result: dutch(100, [3, 3]) as DutchResult, outcomes: [], target: { odds: 1.5, needed: 3 } }));
    expect(p.title).toBe('Target odds 1.50');
    expect(p.boxes.map((b) => b.value).map(plain)).toEqual(['3.00 +200', '1.50', 'H$ 150,00']);
    expect(p.rows[1]!.mark).toBe('needed');
  });
});
