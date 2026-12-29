// BT-285: "Bigger" opens the climb over the page, as large as the window; Esc, a click outside or "Smaller" closes it.
import type { Locator } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const none = { goalRungs: null, goalAmount: 5000, taken: false };
const box = async (l: Locator) => (await l.boundingBox())!;
const size = (l: Locator) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));

test('BT-285: the climb of a dead ladder, large and back', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 950 });
  // one alive holds the page's left column, so the dead one's climb is the narrow one
  await createBet(request, { rolloverId: `al-${tag}`, ladder: none, stake: 100, odds: 2, result: 'pending', betText: `${tag} alive` });
  const picks = ['Wembanyama 30 pts', 'Acuff 25 pts', 'Celtics -5.5', 'Heat ML'];
  for (const [i, p] of picks.entries()) await createBet(request, { rolloverId: `ro-${tag}`, ladder: none, stake: 100 * 2 ** i, odds: 2, result: i < 3 ? 'won' : 'lost', betText: `${tag} ${p}`, placedDate: `2000-01-0${i + 1}`, gameDate: `2000-01-0${i + 1}`, legs: [{ sport: 'NBA', game: 'Spurs vs Knicks', market: '', selection: p, odds: 2, result: i < 3 ? 'won' : 'lost' }] });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const small = page.locator(`[data-testid="ladder-climb"][data-ladder="ro-${tag}"]`);
  const large = page.getByTestId('ladder-climb-large');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const [plot, words] = [await box(small.getByTestId('climb-plot')), await size(small.getByTestId('climb-words').first())];
  const amount = await size(small.locator('[data-over]').first());

  await small.getByRole('button', { name: 'Bigger' }).click();
  await expect(large).toBeVisible();
  const big = await box(large.getByTestId('climb-plot'));
  expect(big.width).toBeGreaterThanOrEqual(2 * plot.width);
  expect(Math.abs(big.width / big.height - plot.width / plot.height)).toBeLessThan(0.05);
  expect(await size(large.getByTestId('climb-words').first())).toBeGreaterThan(1.5 * words);
  expect(await size(large.locator('[data-over]').first())).toBeGreaterThan(1.5 * amount);
  await expect(large.getByTestId('climb-words')).toHaveCount(4);
  await expect(large).toBeInViewport({ ratio: 1 });
  // the words are inside their own steps
  for (const w of await large.getByTestId('climb-words').all()) expect(await w.evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().bottom <= e.closest('ol')!.getBoundingClientRect().bottom)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-285.png` });

  // it follows the window
  await page.setViewportSize({ width: 1920, height: 700 });
  await expect.poll(async () => (await box(large.getByTestId('climb-plot'))).height).toBeLessThan(big.height);
  await expect(large).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1920, height: 950 });

  // Esc closes it and nothing else; a click outside and "Smaller" too
  await page.keyboard.press('Escape');
  await expect(large).toHaveCount(0);
  await expect(small).toBeVisible();
  await small.getByRole('button', { name: 'Bigger' }).click();
  await page.mouse.click(4, 4);
  await expect(large).toHaveCount(0);
  await small.getByRole('button', { name: 'Bigger' }).click();
  await large.getByRole('button', { name: 'Smaller' }).click();
  await expect(large).toHaveCount(0);

  // a rung opens in the Bets log as on the page; Back is the large chart
  await small.getByRole('button', { name: 'Bigger' }).click();
  await large.getByTestId('climb-step').nth(4).getByRole('button').click();
  await expect(page.locator(`[data-key="rollover:ro-${tag}"]`)).toBeVisible();
  await expect(large).toHaveCount(0);
  await page.goBack();
  await expect(large).toBeVisible();
});

test('BT-285: a ladder of many rungs has its words on hover in the large one too', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  for (let i = 0; i < 7; i++) await createBet(request, { placedDate: `2000-01-0${i + 1}`, gameDate: `2000-01-0${i + 1}`, rolloverId: `ro-${tag}`, ladder: none, stake: 10 * 2 ** i, odds: 2, betText: `${tag} r${i + 1}`, result: i < 6 ? 'won' : 'pending' });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  await page.getByTestId('ladder-climb').first().getByRole('button', { name: 'Bigger' }).click();
  const large = page.getByTestId('ladder-climb-large');
  await expect(large).toBeInViewport({ ratio: 1 });
  await large.getByTestId('climb-step').nth(7).hover();
  await expect(large.getByTestId('climb-popup').filter({ visible: true })).toContainText(`${tag} r7`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-285-many.png` });
});
