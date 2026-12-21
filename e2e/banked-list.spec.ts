// The top bar's Banked list with many shots: one line each, all in view on a normal screen; on a short one it scrolls
// inside the window with its link to the Banked tab still in view.
import type { Locator } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const box = async (l: Locator) => (await l.boundingBox())!;

test('19 banked shots fit the screen, and scroll inside it when it is short', async ({ page, request, tag }) => {
  const odds = [1.74, 1.72, 1.71, 1.58, 1.52, 1.7, 1.77, 1.85];
  for (let i = 0; i < 19; i++)
    await createBet(request, { betText: `${tag} ${i}`, stake: 1000 + i, unitSize: 500, odds: odds[i % odds.length], result: 'won', rolloverId: `${tag}-${i}`, banked: true, gameDate: i < 18 ? '2000-01-01' : '2000-01-02' });
  await page.goto('/');
  await page.getByTestId('banked').click();
  const panel = page.getByTestId('banked-panel');
  const list = page.getByTestId('banked-list');
  const items = panel.getByTestId('banked-item');
  const link = panel.getByRole('link', { name: /Banked tab/ });
  await expect(items).toHaveCount(19);

  // every shot in view at once, one line each, nothing cut at the side
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(items.first()).toBeInViewport({ ratio: 1 });
  await expect(items.last()).toBeInViewport({ ratio: 1 });
  expect(await list.evaluate((el) => [el.scrollHeight <= el.clientHeight, el.scrollWidth <= el.clientWidth])).toEqual([true, true]);
  for (const it of await items.all()) expect((await box(it)).height).toBeLessThan(30);
  await items.nth(3).hover();
  await page.screenshot({ path: test.info().outputPath('tall.png') });

  // a short window: the panel ends inside it, its link in view, and the last shot is a scroll away
  await page.setViewportSize({ width: 1600, height: 420 });
  await expect.poll(async () => { const b = await box(panel); return b.y + b.height; }).toBeLessThanOrEqual(420);
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(items.last()).not.toBeInViewport();
  await items.first().hover();
  await page.mouse.wheel(0, 2000);
  await expect(items.last()).toBeInViewport({ ratio: 1 });

  // "what if" on the last one: its result comes into view too
  const last = panel.locator('li').last();
  await last.hover();
  await last.getByTestId('banked-whatif-toggle').click();
  await last.getByTestId('whatif-input').fill('1.2; 1.3; 1.4');
  await expect(last.getByTestId('whatif-odds').last()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath('short.png') });

  // a narrow window: still inside it
  await page.setViewportSize({ width: 700, height: 700 });
  expect((await box(panel)).x).toBeGreaterThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('narrow.png') });
});
