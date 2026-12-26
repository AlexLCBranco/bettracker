// BT-213, BT-241: the climb of the ladder alive under its rungs, a finished one's when it is opened, and the record once, full width.
import { createBet, expect, saved, test } from './helpers';

const goal = { goalRungs: null, goalAmount: 1000, taken: false };

for (const width of [1920, 1815, 1280]) {
  test(`BT-213: at ${width} the ladder alive has its climb, a finished one its own when opened`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height: 900 });
    // dated past every other test's, so it is the open ladder played last
    const day = { placedDate: '2099-01-01', gameDate: '2099-01-01' };
    await createBet(request, { ...day, betText: `${tag} a1`, stake: 100, odds: 2, result: 'won', rolloverId: `ro-${tag}-a`, ladder: goal });
    await createBet(request, { ...day, betText: `${tag} a2`, stake: 200, odds: 2, rolloverId: `ro-${tag}-a`, ladder: goal });
    await createBet(request, { betText: `${tag} b1`, stake: 50, odds: 2, result: 'lost', rolloverId: `ro-${tag}-b`, ladder: { ...goal, goalAmount: null } });
    const requests: string[] = [];
    await page.goto('/ladders');
    const climbOf = (id: string) => page.locator(`[data-testid="ladder-climb"][data-ladder="ro-${tag}-${id}"]`);
    const amounts = (id: string) => climbOf(id).getByTestId('climb-step').evaluateAll((els) => els.map((e) => `${e.dataset.kind} ${e.dataset.amount}`));
    const climb = page.getByTestId('ladder-columns').getByTestId('ladder-climb');
    await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}-a`);
    await expect(climb.getByTestId('climb-text')).toHaveText(/^Rung 2 of a ladder to R\$\s1\.000,00: R\$\s200,00 riding, 20% of the way\.$/);
    expect(await amounts('a')).toEqual(['start 100', 'done 200', 'playing 400']);
    await expect(climb.getByTestId('climb-goal')).toHaveText(/Goal R\$\s1\.000,00/);
    // under the rungs
    const rungs = (await page.getByTestId('ladders-open').boundingBox())!;
    expect((await climb.boundingBox())!.y).toBeGreaterThanOrEqual(rungs.y + rungs.height);

    // the record is there once, under the finished ones, and nothing is wider than the window
    const report = page.getByTestId('ladder-report');
    await expect(report).toHaveCount(1);
    await expect(report.getByTestId('ladders-from')).toHaveCount(4);
    const list = (await page.getByTestId('ladders-finished').boundingBox())!;
    expect((await report.boundingBox())!.y).toBeGreaterThanOrEqual(list.y + list.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // a lost ladder with no goal: its line opens to its own climb, asks the server for nothing, and ← closes it again
    await page.waitForLoadState('networkidle');
    page.on('request', (r) => requests.push(r.url()));
    await expect(climbOf('b')).toHaveCount(0);
    await page.locator(`[data-ladder="ro-${tag}-b"]`).getByTestId('finished-line').click();
    expect(await amounts('b')).toEqual(['start 50', 'lost 0']);
    await expect(climbOf('b').getByTestId('climb-goal')).toHaveCount(0);
    await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}-a`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByTestId('page-back').click();
    await expect(climbOf('b')).toHaveCount(0);
    expect(requests).toEqual([]);
    await saved(page);
  });
}
