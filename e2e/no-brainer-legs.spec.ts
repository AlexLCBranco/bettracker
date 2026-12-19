// The no brainer mark goes on each leg of a combination; the bet shows it only when every leg has it.
import { betsTagged, createBet, expect, test } from './helpers';

test('legs are marked one by one, and the bet follows', async ({ page, request, tag }) => {
  const leg = (s: string) => ({ sport: 'Basketball', game: '', market: '', selection: `${tag} ${s}`, odds: 2, result: 'pending', actual: '' });
  await createBet(request, { type: 'combination', betText: `${tag} a + b`, odds: 4, legs: [leg('a'), leg('b')] });
  const saved = async () => {
    const b = (await betsTagged(request, tag))[0]!;
    return [b.noBrainer, ...b.legs.map((l: { noBrainer?: boolean }) => !!l.noBrainer)];
  };
  await page.goto('/');
  const row = page.getByTestId('bet-row').filter({ hasText: tag });
  const legs = page.getByTestId('leg-row').filter({ hasText: tag });
  await expect(row).toHaveCount(1);
  if (!(await legs.count())) await row.getByRole('button', { name: /legs/i }).first().click();
  await expect(legs).toHaveCount(2);

  await legs.nth(0).hover();
  await legs.nth(0).getByRole('button', { name: 'Mark leg 1 no brainer' }).click();
  await expect(legs.nth(0).getByTestId('no-brainer-chip')).toBeVisible();
  await expect(row.getByTestId('no-brainer-chip')).toHaveCount(0);
  await expect.poll(saved).toEqual([false, true, false]);

  await legs.nth(1).hover();
  await legs.nth(1).getByRole('button', { name: 'Mark leg 2 no brainer' }).click();
  await expect(row.getByTestId('no-brainer-chip')).toBeVisible();
  await expect.poll(saved).toEqual([true, true, true]);

  // the bet's own button takes it off every leg
  await row.hover();
  await row.getByRole('button', { name: 'Remove no brainer' }).click();
  await expect(legs.getByTestId('no-brainer-chip')).toHaveCount(0);
  await expect.poll(saved).toEqual([false, false, false]);
});
