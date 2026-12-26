// BT-193: the Net header is boxes, one meaning each, the ladder's last (BT-240; BT-225: the ladders' money is a line under Open), the same on the Bets and the Analytics pages.
import type { Page } from '@playwright/test';
import { createBet, expect, saved, test, viewMenu } from './helpers';

const boxes = (page: Page) => page.getByTestId('net-boxes').locator(':scope > *');
const scope = async (page: Page, name: string) => {
  await (await viewMenu(page)).getByRole('radio', { name }).click();
  await page.keyboard.press('Escape');
};

test('BT-193: a banked shot waiting and a ladder open: the boxes with their numbers, in units and in money', async ({ page, request, tag }) => {
  const h = { money: 'hypothetical', unitSize: 100 };
  // two days, so the net has a curve
  for (const gameDate of ['2000-01-03', '2000-01-04']) await createBet(request, { ...h, gameDate, betText: `${tag} plain`, stake: 50, odds: 2, result: 'won' });
  await createBet(request, { ...h, betText: `${tag} safe`, stake: 100, odds: 1.5, result: 'won', banked: true, rolloverId: `${tag}-shot` });
  await createBet(request, { ...h, betText: `${tag} rung`, stake: 200, odds: 2, rolloverId: `${tag}-lad`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.goto('/');
  await scope(page, 'Hypothetical H$');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  await page.getByLabel('Search bets').fill(tag);
  await expect(boxes(page)).toHaveCount(4);
  await expect(boxes(page).nth(0)).toHaveText(/^Settled\+1u\+H\$\s100,00$/);
  await expect(boxes(page).nth(1)).toHaveText(/^\+Banked, still riding\+0,5u\+H\$\s50,00$/);
  await expect(boxes(page).nth(2)).toHaveText(/^=If banked count as wins\+1,5u\+H\$\s150,00$/);
  await expect(boxes(page).nth(3)).toHaveText(/^Ladder aliveH\$\s200,00$/);
  await expect(page.getByTestId('net-sign')).toHaveText(['+', '=']);
  await expect(page.getByTestId('stat-pending').getByTestId('in-ladders')).toHaveText(/^in ladders H\$\s200,00$/);
  await expect(page.getByTestId('net-settled').getByTestId('net-spark')).toBeVisible();

  // one size, side by side; on a narrow window they wrap and nothing runs out of its box
  for (const width of [1920, 1900, 1600, 1280, 800]) {
    await page.setViewportSize({ width, height: 900 });
    const at = await boxes(page).evaluateAll((els) => els.map((e) => ({ w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), y: Math.round(e.getBoundingClientRect().y), over: e.scrollWidth > e.clientWidth })));
    expect(new Set(at.map((b) => b.w)).size, `${width}`).toBe(1);
    expect(at.some((b) => b.over), `${width}`).toBe(false);
    if (width >= 1600) expect(new Set(at.map((b) => `${b.y} ${b.h}`)).size, `${width}`).toBe(1);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-193-${width}.png`, clip: { x: 0, y: 0, width, height: 500 } });
  }
  await page.setViewportSize({ width: 1600, height: 900 });

  // no banked shot in the bets shown: the net's box and the ladder's, no sign; the ladders' amount follows no filter
  await page.getByLabel('Search bets').fill(`${tag} plain`);
  await expect(boxes(page)).toHaveCount(2);
  await expect(page.getByTestId('net-sign')).toHaveCount(0);
  await expect(page.getByTestId('in-ladders')).toHaveText(/^in ladders H\$\s200,00$/);

  // Analytics: the same boxes (every bet of this money, so only the labels and the sum are this test's)
  await page.goto('/analytics');
  await expect(boxes(page)).toHaveCount(4);
  await expect(page.getByTestId('in-ladders')).toHaveText(/^in ladders \S+/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-193-an.png` });
  const amount = async (id: string) => Number((await page.getByTestId(id).textContent())!.replace(/^[+=]/, '').replace(/^[^+\-\d]*/, '').replace(/[^\d,\-]/g, '').replace(',', '.'));
  expect((await amount('net-settled')) + (await amount('net-banked'))).toBeCloseTo(await amount('stat-banked-as-wins'), 2);

  await scope(page, 'All');
  await expect(page.getByTestId('net-boxes')).toHaveCount(2);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-193-all.png` });
  await saved(page);
});

test('BT-240: the ladder box: none, one, two; no period moves it, and a click opens the Ladders page', async ({ page, request, tag }) => {
  const h = { money: 'hypothetical', gameDate: '2000-01-03', odds: 2, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  await scope(page, 'Hypothetical H$');
  const box = page.getByTestId('net-ladder');
  await expect(box).toHaveText('LadderNo ladder alive');
  await createBet(request, { ...h, betText: `${tag} one`, stake: 200, rolloverId: `${tag}-a` });
  await page.reload();
  await expect(box).toHaveText(/^Ladder aliveH\$\s200,00$/);
  await createBet(request, { ...h, betText: `${tag} two`, stake: 50, result: 'won', rolloverId: `${tag}-b` });
  await page.reload();
  await expect(box).toHaveText(/^Ladder aliveH\$\s300,00\s*2 ladders$/);
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'Today' }).click();
  await expect(box).toHaveText(/^Ladder aliveH\$\s300,00\s*2 ladders$/);
  await box.click();
  await expect(page).toHaveURL(/\/ladders$/);
});
