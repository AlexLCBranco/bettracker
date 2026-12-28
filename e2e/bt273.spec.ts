// BT-273: the "Ladder alive" box says nothing of the ladders that are over.
import { createBet, expect, test } from './helpers';

test('BT-273: with a dead ladder and one alive, the box has no "dead", on the Bets and Analytics pages', async ({ page, request, tag }) => {
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { betText: `${tag} falls`, stake: 100, result: 'lost', rolloverId: `${tag}-dead`, ladder });
  await createBet(request, { betText: `${tag} climbs`, stake: 100, rolloverId: `${tag}-alive`, ladder });
  for (const path of ['/', '/analytics']) {
    await page.goto(path);
    const box = page.getByTestId('net-ladder');
    await expect(box).toContainText('Ladder alive');
    await expect(box).not.toContainText(/dead|Ladders:/);
  }
  await page.goto('/ladders');
  await expect(page.getByTestId('finished-ladder').filter({ hasText: tag })).toContainText('Dead');
});
