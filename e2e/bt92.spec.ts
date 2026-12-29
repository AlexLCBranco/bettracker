// BT-92: the Calendar fills the window (no page scroll, the grid's bottom near the window's) at the owner's size and a
// small laptop's, and a day with bets has buttons that open their targets without opening the day panel.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

for (const size of [
  { width: 1909, height: 898 },
  { width: 1366, height: 768 },
]) {
  test(`BT-92: the calendar fills ${size.width}×${size.height} without scrolling`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/analytics?tab=calendar&month=2000-01');
    const grid = page.getByTestId('cal-grid');
    await expect(grid).toBeVisible();
    // the rows share the height: give the layout a frame to settle, then measure
    await expect
      .poll(async () => size.height - (await grid.boundingBox())!.y - (await grid.boundingBox())!.height)
      .toBeLessThanOrEqual(16);
    expect(size.height - ((await grid.boundingBox())!.y + (await grid.boundingBox())!.height)).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
    // the weeks share it evenly
    const heights = await page.getByTestId('cal-day').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
    // the version mark covers no day
    const v = (await page.getByTestId('site-version').boundingBox())!;
    const g = (await grid.boundingBox())!;
    expect(v.x).toBeGreaterThanOrEqual(g.x + g.width);
  });
}

test('BT-92: a day with bets has Slate, whiteboard and count buttons; they never open the panel', async ({ page, request, tag, context }) => {
  await panelAsCards(page);
  await createBet(request, { betText: `${tag} one`, placedDate: '2000-01-12', gameDate: '2000-01-12' });
  await createBet(request, { betText: `${tag} two`, placedDate: '2000-01-12', gameDate: '2000-01-12', result: 'won' });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator('[data-testid=cal-cell][data-date="2000-01-12"]');
  const panel = page.getByTestId('day-panel');

  // shown all the time, not only on hover; an empty day has none
  await expect(cell.getByTestId('cal-btn-nba')).toHaveAttribute('href', /layout=slate&on=2000-01-12/);
  await expect(cell.getByTestId('cal-btn-football')).toHaveAttribute('href', /football\?day=2000-01-12&date=2000-01-12$/);
  await expect(cell.getByTestId('cal-btn-board')).toHaveAttribute('href', /\?date=2000-01-12/);
  await expect(cell.getByTestId('cal-btn-nba')).toHaveAttribute('title', 'NBA Slate, 12 Jan 2000');
  await expect(cell.getByTestId('cal-btn-bets')).toHaveText('2 bets');
  await expect(page.locator('[data-testid=cal-cell][data-date="2000-01-13"]').getByTestId('cal-buttons')).toHaveCount(0);

  // each link opens its page in a new tab, and the day panel stays shut
  for (const [id, url] of [
    ['cal-btn-nba', /on=2000-01-12/],
    ['cal-btn-football', /date=2000-01-12/],
    ['cal-btn-board', /date=2000-01-12/],
  ] as const) {
    // the target sites are other apps: answer them here, so the test never leaves the machine
    await context.route(url, (r) => r.fulfill({ body: 'ok', contentType: 'text/plain' }));
    const popup = context.waitForEvent('page');
    await cell.getByTestId(id).click();
    const p = await popup;
    expect(p.url()).toMatch(url);
    await p.close();
    await expect(panel).toHaveCount(0);
  }

  // the count opens the day's cards
  await cell.getByTestId('cal-btn-bets').click();
  await expect(panel).toHaveAttribute('data-date', '2000-01-12');
  await expect(panel.getByTestId('bet-card')).toHaveCount(2);
  // the count of the open day closes it, as a click on the day does
  await cell.getByTestId('cal-btn-bets').click();
  await expect(panel).toHaveCount(0);
});
