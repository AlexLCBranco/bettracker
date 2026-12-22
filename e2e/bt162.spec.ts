// BT-162: on the Open tab the bet added last is on top of its day, and the arrows walk the rows in the order drawn.
import { createBet, expect, test } from './helpers';

test('BT-162: Open, newest bet on top inside each day; ↓ follows the drawn order', async ({ page, request, tag }) => {
  const add = (name: string, gameDate: string) => createBet(request, { betText: `${tag} ${name}`, gameDate });
  const old = await add('old', '2000-01-02');
  const oldNew = await add('old new', '2000-01-02');
  const later = await add('later', '2099-01-08');
  const laterNew = await add('later new', '2099-01-08');
  // added last of all, for the earliest day: the days keep their order
  const first = await add('first day', '2000-01-01');
  const order = [first, oldNew, old, laterNew, later].map((b) => `bet:${b.id}`);

  await page.goto('/?tab=open');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const rows = page.locator('[data-testid=bet-table] tr[data-key]');
  await expect(rows).toHaveCount(5);
  expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))).toEqual(order);
  await expect(page.getByTestId('open-section')).toHaveText(['Ready to settle', 'Later']);
  for (const key of order) {
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('tr[data-selected]')).toHaveAttribute('data-key', key);
  }
});
