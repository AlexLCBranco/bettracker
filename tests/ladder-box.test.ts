// BT-240: the Net header's fourth box.
import { expect, it } from 'vitest';
import { ladderBox } from '@/lib/headline';

const said = (b: ReturnType<typeof ladderBox>) => [b.label, ...b.figures.map((f) => `${f.text} · ${f.inMoney}`.replace(/\s/g, ' ')), b.count];
it('BT-240: none, one and two ladders alive; in units the money is beside them', () => {
  const unit = () => 1000;
  expect(said(ladderBox({ ladders: 0, amounts: [] }, unit))).toEqual(['No ladder alive', '']);
  const one = { ladders: 1, amounts: [{ money: 'hypothetical' as const, amount: 15337.14 }] };
  expect(said(ladderBox(one, unit))).toEqual(['Ladder alive', '15,34u · H$ 15.337,14', '']);
  expect(said(ladderBox(one, () => null))).toEqual(['Ladder alive', 'H$ 15.337,14 · ', '']);
  // two kinds of money are never added up
  expect(said(ladderBox({ ladders: 2, amounts: [{ money: 'real', amount: 500 }, { money: 'bonus', amount: 40 }] }, (m) => (m === 'real' ? 100 : null)))).toEqual(['Ladder alive', '5u · R$ 500,00', 'B$ 40,00 · ', '2 ladders']);
});
