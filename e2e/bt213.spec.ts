// BT-213: on a wide window the Ladders page has a column at the right: the climb of the ladder selected, and the record.
import { createBet, expect, saved, test } from './helpers';

const goal = { goalRungs: null, goalAmount: 1000, taken: false };

for (const width of [1920, 1815]) {
  test(`BT-213: at ${width} the climb follows the selected ladder, over the record`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height: 900 });
    const at = (id: string) => page.locator(`[data-testid="rollover-row"][data-rollover-id="ro-${tag}-${id}"]`);
    // dated past every other test's, so it is the open ladder played last
    const day = { placedDate: '2099-01-01', gameDate: '2099-01-01' };
    await createBet(request, { ...day, betText: `${tag} a1`, stake: 100, odds: 2, result: 'won', rolloverId: `ro-${tag}-a`, ladder: goal });
    await createBet(request, { ...day, betText: `${tag} a2`, stake: 200, odds: 2, rolloverId: `ro-${tag}-a`, ladder: goal });
    await createBet(request, { betText: `${tag} b1`, stake: 50, odds: 2, result: 'lost', rolloverId: `ro-${tag}-b`, ladder: { ...goal, goalAmount: null } });
    const requests: string[] = [];
    await page.goto('/ladders');
    const rail = page.getByTestId('ladder-rail');
    const climb = rail.getByTestId('ladder-climb');
    const amounts = () => climb.getByTestId('climb-step').evaluateAll((els) => els.map((e) => `${e.dataset.kind} ${e.dataset.amount}`));
    await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}-a`);
    await expect(climb.getByTestId('climb-text')).toHaveText(/^Rung 2 of a ladder to R\$\s1\.000,00: R\$\s200,00 riding, 20% of the way\.$/);
    expect(await amounts()).toEqual(['start 100', 'done 200', 'playing 400']);
    await expect(climb.getByTestId('climb-goal')).toHaveText(/Goal R\$\s1\.000,00/);

    // the record is here, once, and nothing is wider than the column or the window
    await expect(page.getByTestId('ladder-report')).toHaveCount(1);
    await expect(rail.getByTestId('ladder-report')).toHaveCount(1);
    await expect(rail.getByTestId('ladders-from')).toHaveCount(4);
    expect(await rail.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const list = (await page.getByTestId('ladders-open').boundingBox())!;
    expect((await rail.boundingBox())!.x).toBeGreaterThanOrEqual(list.x + list.width);
    expect((await rail.boundingBox())!.width).toBeGreaterThanOrEqual(320);

    // another ladder: lost, with no goal; it asks the server for nothing and is no step of ← →
    // the page's own scripts are all in first: on a busy PC the last ones came after the click
    await page.waitForLoadState('networkidle');
    page.on('request', (r) => requests.push(r.url()));
    const steps = await page.evaluate(() => history.length);
    await at('b').locator('[data-col=profit]').click();
    await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}-b`);
    expect(await amounts()).toEqual(['start 50', 'lost 0']);
    await expect(climb.getByTestId('climb-goal')).toHaveCount(0);
    expect(await page.evaluate(() => history.length)).toBe(steps);
    expect(requests).toEqual([]);
    // still in view with the page scrolled to its end
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(climb.getByRole('heading', { name: 'The climb' })).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}-a`);
    await saved(page);
  });
}

test('BT-213: at 1280 the page is as before: no column, the record under the lists', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await createBet(request, { betText: `${tag} a1`, stake: 100, odds: 2, rolloverId: `ro-${tag}`, ladder: goal });
  await page.goto('/ladders');
  await expect(page.getByTestId('ladder-report')).toHaveCount(1);
  await expect(page.getByTestId('ladder-rail')).toHaveCount(0);
  await expect(page.getByTestId('ladder-climb')).toHaveCount(0);
  const list = (await page.getByTestId('ladders-finished').boundingBox())!;
  const record = (await page.getByTestId('ladder-report').boundingBox())!;
  expect(record.y).toBeGreaterThanOrEqual(list.y + list.height);
  await expect(page.getByTestId('ladder-report').getByRole('heading', { name: 'Record' })).toBeVisible();
});
