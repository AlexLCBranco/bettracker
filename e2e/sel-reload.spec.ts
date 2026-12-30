// A link to a bet ("/?sel=…") from another page: `sel` leaves the address while Next may still be loading the page. That once made Next
// reload the whole page, and a reload starts with no row selected. It took a click made before the link was preloaded,
// so here that preload is always late, and the rest of the page later still.
import { createBet, expect, test } from './helpers';

test('a step of the climb opens its bet selected, with no reload, however late the page arrives', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const won = await createBet(request, { betText: `${tag} winner`, stake: 50, odds: 2, result: 'won' });
  const rolloverId = `ro-${tag}`;
  const ladder = { goalRungs: null, goalAmount: 3000, taken: false, from: [won.id] };
  await createBet(request, { betText: `Wemby ${tag}`, stake: 100, odds: 2, placedDate: '2099-01-02', gameDate: '2099-01-02', rolloverId, ladder });
  let held = 0;
  let clicked = () => {};
  const click = new Promise<void>((r) => (clicked = r));
  await page.route(/\/bets\?.*_rsc=/, async (route) => {
    // the route comes at once, the link's preload only after the click, the rest of the page long after it
    const h = route.request().headers();
    const rest = !h['next-router-prefetch'] && route.request().url().includes('sel=');
    if (rest) held++;
    if (rest || h['next-router-segment-prefetch']?.includes('__PAGE__')) await click.then(() => new Promise((r) => setTimeout(r, rest ? 1500 : 300)));
    await route.continue().catch(() => undefined);
  });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${rolloverId}`)}`);
  const step = page.getByTestId('climb-step').nth(0).getByRole('button');
  await expect(step).toBeVisible();
  let loads = 0;
  page.on('request', (r) => void (r.isNavigationRequest() && loads++));
  await step.click();
  clicked();
  const row = page.locator(`tr[data-bet-id="${won.id}"]`).first();
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(page).toHaveURL(/\/bets$/);
  await page.waitForTimeout(2500); // past the held answer, and what it once set off
  expect(held).toBeGreaterThan(0);
  expect(loads).toBe(0);
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(page).toHaveURL(/\/bets$/);
  // Back is the ladder, in one step
  await page.goBack();
  await expect(page.getByTestId('ladder-climb')).toBeVisible();
});
