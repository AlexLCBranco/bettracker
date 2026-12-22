// BT-154: a right-click on a row of the Bets table opens its "⋯" menu at the mouse, with settle at the top.
import type { Locator, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const openLog = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
};
const row = (page: Page, id: string) => page.locator(`[data-testid=bet-row][data-bet-id="${id}"]`);
const menu = (page: Page) => page.getByRole('menu');
const item = (page: Page, name: string) => menu(page).getByRole('menuitem', { name, exact: true });
const rightClick = (l: Locator) => l.click({ button: 'right' });

test('BT-154: right-click settles a pending bet, at the mouse, and it can be undone', async ({ page, request, tag }) => {
  const a = await createBet(request, { betText: `${tag} a` });
  const b = await createBet(request, { betText: `${tag} b`, result: 'won' });
  const result = async (id: string) => (await betsTagged(request, tag)).find((x) => x.id === id)?.result;
  await openLog(page, tag);
  await expect(page.getByTestId('bet-row')).toHaveCount(2);

  const text = row(page, a.id).getByTestId('bet-text');
  const at = (await text.boundingBox())!;
  await text.click({ button: 'right', position: { x: 20, y: 8 } });
  await expect(row(page, a.id)).toHaveAttribute('data-selected', 'true');
  const box = (await menu(page).boundingBox())!;
  expect(Math.abs(box.x - (at.x + 20))).toBeLessThan(3);
  expect(Math.abs(box.y - (at.y + 8))).toBeLessThan(3);
  expect(await menu(page).getByRole('menuitem').evaluateAll((l) => l.slice(0, 6).map((x) => x.getAttribute('aria-label')))).toEqual(['Won', 'Lost', 'Void', 'Cash-out', 'Half-won', 'Half-lost']);
  // a stray Enter settles nothing
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeVisible();
  await item(page, 'Won').click();
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(() => result(a.id)).toBe('won');
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect.poll(() => result(a.id)).toBe('pending');

  // half results, and the cash-out box
  await rightClick(text);
  await item(page, 'Half-lost').click();
  await expect.poll(() => result(a.id)).toBe('half-lost');
  await page.keyboard.press('Control+z');
  await expect.poll(() => result(a.id)).toBe('pending');
  await rightClick(text);
  await item(page, 'Cash-out').click();
  await expect(page.getByLabel('Cash-out amount')).toBeFocused();
  await page.keyboard.press('Escape');

  // a settled bet: the same menu without the settle items
  await rightClick(row(page, b.id).getByTestId('bet-text'));
  await expect(item(page, 'Duplicate')).toBeVisible();
  await expect(item(page, 'Won')).toHaveCount(0);
  // Esc, a click elsewhere and a scroll close it
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await rightClick(text);
  await expect(menu(page)).toBeVisible();
  await page.getByRole('tablist', { name: 'Show' }).click({ position: { x: 600, y: 5 } });
  await expect(menu(page)).toHaveCount(0);
  await rightClick(text);
  await expect(menu(page)).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 420 });
  await page.mouse.wheel(0, 120);
  await expect(menu(page)).toHaveCount(0);
});

test('BT-154: links and text boxes keep the browser menu; a day heading has its own; the menu stays in the window', async ({ page, request, tag }) => {
  const nba = await createBet(request, { betText: '', gameDate: '2026-10-22', legs: [{ sport: 'NBA', game: 'Cavs @ Sixers', selection: `${tag} Maxey 25+`, odds: 2 }] });
  await openLog(page, tag);
  // true when the app took the right-click (the browser's own menu does not show then)
  const taken = (l: Locator) => l.evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })));
  const link = row(page, nba.id).getByTestId('game-link').first();
  expect(await taken(link)).toBe(false);
  await expect(menu(page)).toHaveCount(0);
  await row(page, nba.id).getByRole('button', { name: 'Edit Stake' }).dblclick();
  expect(await taken(row(page, nba.id).locator('input').first())).toBe(false);
  await expect(menu(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  const day = page.getByTestId('day-header').first();
  expect(await taken(day.getByTestId('day-link-board'))).toBe(false);
  await rightClick(day.getByTestId('day-label'));
  for (const name of ['Board', 'Games', 'Copy cards', '+ note', 'NBA', 'Football']) await expect(item(page, name)).toBeVisible();
  await item(page, '+ note').click();
  await expect(page.getByTestId('day-note-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await rightClick(day.getByTestId('day-label'));
  await item(page, 'Games').click();
  await expect(page.getByTestId('game-row')).toHaveCount(1);
  await rightClick(day.getByTestId('day-label'));
  await item(page, 'Show the bets').click();
  await expect(row(page, nba.id)).toBeVisible();

  // near the bottom of the window it opens upward
  const y = (await row(page, nba.id).boundingBox())!.y;
  await page.setViewportSize({ width: 1280, height: Math.round(y) + 60 });
  await rightClick(row(page, nba.id).getByTestId('bet-text'));
  const box = (await menu(page).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(Math.round(y) + 60);
});

test('BT-154: a dutch, a split, a leg, a rollover and a ladder each open their own menu', async ({ page, request, tag }) => {
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  const home = await createBet(request, { betText: '', dutchId: d, legs: [{ selection: `${tag} Home`, odds: 2 }] });
  const away = await createBet(request, { betText: '', dutchId: d, legs: [{ selection: `${tag} Away`, odds: 2 }] });
  const combo = await createBet(request, { betText: `${tag} combo`, type: 'combination', odds: 4, legs: [{ selection: 'one', odds: 2 }, { selection: 'two', odds: 2 }] });
  const ro = `${tag}-ro`.replace(/[^A-Za-z0-9_-]/g, '');
  const la = `${tag}-la`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const [id, ladder] of [[ro, null], [la, {}]] as const) {
    await createBet(request, { betText: `${tag} ${id} 1`, rolloverId: id, result: 'won', ...(ladder ? { ladder: { goalRungs: null, goalAmount: null, taken: false } } : {}) });
    await createBet(request, { betText: `${tag} ${id} 2`, rolloverId: id, stake: 20, placedDate: '2000-01-02', gameDate: '2000-01-02', ...(ladder ? { ladder: { goalRungs: null, goalAmount: null, taken: false } } : {}) });
  }
  const all = async () => new Map((await betsTagged(request, tag)).map((b) => [b.id, b]));
  await openLog(page, tag);

  // a leg, then the split, then the whole dutch
  await row(page, combo.id).getByRole('button', { name: /legs/ }).click();
  const leg = page.locator(`[data-leg-of="${combo.id}"]`).first();
  await rightClick(leg.getByTestId('bet-text'));
  await item(page, 'Won').click();
  await expect.poll(async () => (await all()).get(combo.id)!.legs.map((l) => l.result)).toEqual(['won', 'pending']);
  await rightClick(row(page, home.id).getByTestId('bet-text'));
  await expect(item(page, 'Half-won')).toBeVisible();
  await expect(item(page, 'Edit')).toBeVisible();
  await page.keyboard.press('Escape');
  await rightClick(page.getByTestId('dutch-name'));
  await expect(page.locator(`[data-dutch-id="${d}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(item(page, 'Duplicate dutch')).toBeVisible();
  await item(page, `Only ${tag} Home won`).click();
  await expect.poll(async () => [home, away].map(((m) => (b: { id: string }) => m.get(b.id)!.result)(await all()))).toEqual(['won', 'lost']);

  // a rollover's and a ladder's header: the bet being played, then its own actions
  for (const [id, del] of [[ro, 'Delete rollover'], [la, 'Delete ladder']] as const) {
    await rightClick(page.locator(`[data-key="rollover:${id}"]`).getByTestId('bet-text'));
    await expect(item(page, del)).toBeVisible();
    await expect(item(page, 'Won')).toBeVisible();
    await page.keyboard.press('Escape');
  }

  // the ladder log is the same table
  await page.goto(`/ladders?sel=rollover:${la}`);
  await rightClick(page.locator(`[data-key="rollover:${la}"]`).getByTestId('bet-text'));
  await expect(item(page, 'Show in Bets')).toBeVisible();
  await item(page, 'Won').click();
  await expect.poll(async () => [...(await all()).values()].filter((b) => b.rolloverId === la).map((b) => b.result)).toEqual(['won', 'won']);
});
