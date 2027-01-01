// BT-196: a day's cards come in two heights, tall (lines under it) then short, in even rows read left to right.
import type { Page } from '@playwright/test';
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const day = { placedDate: '2000-01-05', gameDate: '2000-01-05', stake: 100 };
const openDay = async (page: Page) => {
  await panelAsCards(page);
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator('[data-testid=cal-day][data-date="2000-01-05"]').click();
  await expect(page.getByTestId('panel-cards')).toBeVisible();
};
const boxes = (page: Page) =>
  page.getByTestId('panel-card').evaluateAll((els) =>
    els.map((e) => {
      const card = e.querySelector('[data-testid=bet-card]')!;
      const r = card.getBoundingClientRect();
      return { kind: card.getAttribute('data-kind'), text: card.textContent, x: Math.round(r.x), y: Math.round(r.y), h: Math.round(r.height), odds: Math.round(card.querySelector('[data-testid=card-odds]')!.getBoundingClientRect().y - r.y), cut: card.scrollWidth > card.clientWidth };
    }),
  );

test('BT-196: three dutches and three plain bets are two rows of three, each row one height', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const game = `${tag} A vs B`;
  const plain = (name: string, over: object = {}) => createBet(request, { ...day, betText: `${tag} ${name}`, result: 'won', legs: [{ selection: `${tag} ${name}`, game, odds: 2 }], ...over });
  await plain('one');
  for (const d of ['a', 'b', 'c']) {
    for (const n of [1, 2]) await createBet(request, { ...day, dutchId: `${tag}-${d}`, betText: `${tag} ${d}${n}`, odds: 3, result: n === 1 ? 'won' : 'lost', ...(d === 'b' ? { label: 'late scratch' } : {}) });
    if (d === 'a') await plain('with a name that needs two lines', { label: 'bad beat', noBrainer: true });
    if (d === 'b') await plain('two', { legs: [{ selection: `${tag} two`, game, odds: 2, actual: '112-111' }] });
  }
  await openDay(page);
  const b = await boxes(page);
  await page.screenshot({ path: test.info().outputPath('two-rows.png') });
  expect(b.map((c) => c.kind)).toEqual(['dutch', 'dutch', 'dutch', 'bet', 'bet', 'bet']);
  for (const row of [b.slice(0, 3), b.slice(3)]) {
    expect(new Set(row.map((c) => c.y)).size).toBe(1);
    expect(new Set(row.map((c) => c.h)).size).toBe(1);
    // the odds sit on one line across the row
    expect(new Set(row.map((c) => c.odds)).size).toBe(1);
    expect(row.map((c) => c.x - row[0]!.x)).toEqual([0, 312, 624]);
  }
  expect(b[0]!.h).toBeGreaterThan(b[3]!.h);
  expect(b[3]!.y - b[0]!.y).toBe(b[0]!.h + 16);
  expect(b.some((c) => c.cut)).toBe(false);
});

test('BT-196: neither the name, the tags, a cash-out nor what happened changes the height; a third line does, for its whole row', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  // one row each: a row's height is its tallest card's, so each variant is looked at alone
  const heights: Record<string, number> = {};
  const one = async (name: string, over: object[]) => {
    const made = [];
    for (const o of over) made.push(await createBet(request, { ...day, betText: `${tag} x`, result: 'won', ...o }));
    await openDay(page);
    await expect(page.getByTestId('panel-card')).toHaveCount(1);
    heights[name] = (await boxes(page))[0]!.h;
    if (name === 'three') await page.screenshot({ path: test.info().outputPath('three.png') });
    for (const m of made) await request.delete(`/api/bets/${m.id}`);
  };
  await one('bare', [{ legs: [{ selection: `${tag} x`, game: '', odds: 2 }] }]);
  await one('long', [{ betText: `${tag} long enough for two`, label: 'bad beat', noBrainer: true }]);
  await one('cashed', [{ betText: 'Luka Doncic over 29.5 points', result: 'cash-out', cashout: 120, wouldHave: 'lost' }]);
  await one('actual', [{ legs: [{ selection: `${tag} x`, odds: 2, actual: '112-111' }] }]);
  const legs = (n: number, odds: number | null) => Array.from({ length: n }, (_, i) => ({ selection: `leg ${i + 1}`, odds }));
  await one('combo', [{ type: 'combination', legs: legs(2, 1.5) }]);
  await one('combo without odds', [{ type: 'combination', legs: legs(2, null) }]);
  await one('dutch', [1, 2].map((n) => ({ dutchId: `${tag}-d`, betText: `${tag} ${n}` })));
  await one('one-bet shot', [{ rolloverId: `${tag}-r`, banked: true, odds: 1.5 }]);
  await one('dutch with a long name', [1, 2].map((n) => ({ dutchId: `${tag}-l`, betText: `Player ${n} over 25`, label: 'bad beat', result: n === 1 ? 'won' : 'lost' })));
  await one('three', [{ type: 'combination', legs: legs(3, 1.5) }]);
  const { bare, long, cashed, actual, three, ...tall } = heights;
  expect([long, cashed, actual]).toEqual([bare, bare, bare]);
  expect(tall).toEqual(Object.fromEntries(Object.keys(tall).map((k) => [k, tall.dutch])));
  expect(three!).toBeGreaterThan(tall.dutch!);
});
