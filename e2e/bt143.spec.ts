// BT-143: hovering an item of the top bar's Banked list shows the bets inside it.
import type { Locator, Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');

/** The card is inside the window and off the item it belongs to. */
async function wellPlaced(page: Page, card: Locator, item: Locator) {
  const c = (await card.boundingBox())!;
  const i = (await item.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(c.x).toBeGreaterThanOrEqual(0);
  expect(c.y).toBeGreaterThanOrEqual(0);
  expect(c.x + c.width).toBeLessThanOrEqual(width);
  expect(c.y + c.height).toBeLessThanOrEqual(height);
  expect(c.x + c.width <= i.x || c.x >= i.x + i.width || c.y + c.height <= i.y || c.y >= i.y + i.height).toBe(true);
}

test('BT-143: a banked bet, a rollover of two and a dutch split each show their bets; a ladder is not in the list; the click still opens it', async ({ page, request, tag }) => {
  const long = `${tag} single ${'a very long pick that has to wrap '.repeat(4)}end`;
  const single = await createBet(request, { betText: long, stake: 1001, odds: 1.5, result: 'won', rolloverId: rid(tag, 's'), banked: true, label: `${tag} tag` });
  const two = rid(tag, 'two');
  await createBet(request, { betText: `${tag} first`, stake: 1002, odds: 1.5, result: 'won', rolloverId: two, banked: true });
  await createBet(request, { betText: `${tag} second`, stake: 1503, odds: 1.2, result: 'won', rolloverId: two, banked: true, gameDate: '2000-01-02' });
  const dutchId = rid(tag, 'd');
  await createBet(request, { betText: `${tag} home`, stake: 466.2, odds: 3, result: 'won', dutchId, rolloverId: rid(tag, 'ds'), banked: true });
  await createBet(request, { betText: `${tag} away`, stake: 533.8, odds: 1.8, result: 'lost', dutchId });
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { betText: `${tag} rung one`, stake: 1004, odds: 2, result: 'won', rolloverId: rid(tag, 'l'), ladder });

  await page.goto('/');
  await page.getByTestId('banked').click();
  const item = (amount: RegExp) => page.getByTestId('banked-item').filter({ hasText: amount });
  const card = page.getByTestId('banked-card');
  const lines = card.getByTestId('banked-card-line');
  await expect(card).toHaveCount(0);

  const one = item(/R\$\s1\.501,50/);
  await expect(one).not.toHaveAttribute('title');
  await one.getByTestId('banked-odds').hover();
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(long);
  await expect(lines).toContainText(/@ 1\.50 · R\$\s1\.001,00 → R\$\s1\.501,50 · 1 Jan 2000/);
  await expect(lines).toContainText(`${tag} tag`);
  await expect(card).toContainText('Click to open it on the Bets page');
  await wellPlaced(page, card, one);
  await page.screenshot({ path: 'test-results/bt143-single.png' });

  const pair = item(/R\$\s1\.803,60/);
  await pair.getByTestId('banked-odds').hover();
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText(new RegExp(`${tag} first @ 1\\.50 · R\\$\\s1\\.002,00 → R\\$\\s1\\.503,00 · 1 Jan 2000`));
  await expect(lines.nth(1)).toContainText(new RegExp(`${tag} second @ 1\\.20 · R\\$\\s1\\.503,00 → R\\$\\s1\\.803,60 · 2 Jan 2000`));
  await wellPlaced(page, card, pair);

  await item(/R\$\s1\.398,60/).getByTestId('banked-odds').hover();
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(`won: ${tag} home`);
  await expect(lines).toContainText(/R\$\s1\.000,00 → R\$\s1\.398,60/);

  // a ladder's won rung is not a banked shot: not in the list nor on the Banked tab
  await expect(item(/R\$\s2\.008,00/)).toHaveCount(0);

  // off the list: gone; on focus: back
  await page.mouse.move(5, 800);
  await expect(card).toHaveCount(0);
  await pair.focus();
  await expect(lines).toHaveCount(2);

  // not while its own "what if" is open
  const li = page.getByTestId('banked-panel').locator('li').filter({ has: page.getByTestId('banked-item').filter({ hasText: /R\$\s1\.803,60/ }) });
  const toggle = li.getByTestId('banked-whatif-toggle');
  await expect(toggle).toHaveAttribute('title', /What if/);
  await toggle.click();
  await expect(li.getByTestId('whatif-input')).toBeVisible();
  await pair.getByTestId('banked-odds').hover();
  await expect(card).toHaveCount(0);
  await one.getByTestId('banked-odds').hover();
  await expect(card).toBeVisible();
  await toggle.click();

  // a narrow window has no room beside the list: still inside it and off the item
  await page.setViewportSize({ width: 700, height: 700 });
  await page.mouse.move(5, 690);
  await one.getByTestId('banked-odds').hover();
  await expect(card).toBeVisible();
  await wellPlaced(page, card, one);
  await page.setViewportSize({ width: 1600, height: 900 });

  await one.click();
  await expect(page).toHaveURL(/tab=banked/);
  await expect(card).toHaveCount(0);
  await expect(page.locator(`[data-key="rollover:${single.rolloverId}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.locator(`[data-key="rollover:${rid(tag, 'l')}"]`)).toHaveCount(0);
});
