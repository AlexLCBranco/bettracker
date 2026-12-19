// A dead ladder's planned picks start a new one: the pick chosen is its first bet, the others are planned on it.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('a lost ladder starts a new one from its plan, in one undo step', async ({ page, request, tag }) => {
  const planned = [
    { id: 'a', selection: `${tag} Pacers ML`, odds: 1.82, date: '2000-01-03' },
    { id: 'b', selection: `${tag} Knicks ML`, odds: null, date: '' },
  ];
  await createBet(request, { betText: `${tag} first`, stake: 70, odds: 2, money: 'hypothetical', rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: 800, taken: false, planned } });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/ladders');
  const old = page.locator(`[data-rollover-id="${tag}-l"]`);
  await old.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(old).toHaveAttribute('data-outcome', 'lost');
  await expect(old.getByTestId('plan-add')).toHaveCount(0);
  await expect(old.getByTestId('planned-pick')).toHaveCount(2);
  await old.getByTestId('planned-pick').first().getByRole('button', { name: 'Start new ladder' }).click();

  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByLabel('Ladder', { exact: true })).toBeChecked();
  await expect(form.getByLabel('Stake')).toHaveValue('70');
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('1.82');
  await expect(form.getByLabel('Goal amount')).toHaveValue('800');
  await expect(form.getByTestId('handed-plan')).toContainText('Knicks ML');
  // closed without saving: nothing moved
  await page.keyboard.press('Escape');
  await expect(old.getByTestId('planned-pick')).toHaveCount(2);
  await old.getByTestId('planned-pick').first().getByRole('button', { name: 'Start new ladder' }).click();
  await form.getByLabel('Stake').fill('50');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  const fresh = page.getByTestId('ladders-open').getByTestId('rollover-row').filter({ hasText: `${tag} Pacers ML` });
  await expect(fresh.getByTestId('planned-pick')).toHaveCount(1);
  await expect(fresh.getByTestId('planned-pick')).toContainText('Knicks ML');
  await expect(old.getByTestId('planned-pick')).toHaveCount(0);
  await saved(page);
  const bets = await betsTagged(request, tag);
  expect(bets.find((b) => b.rolloverId === `${tag}-l`)).toMatchObject({ result: 'lost', ladder: { goalRungs: null, goalAmount: 800, taken: false } });
  expect(bets.find((b) => b.rolloverId !== `${tag}-l`)).toMatchObject({ stake: 50, odds: 1.82, money: 'hypothetical', gameDate: '2000-01-03', result: 'pending', ladder: { goalAmount: 800, planned: [planned[1]] } });

  await page.keyboard.press('Control+z');
  await expect(fresh).toHaveCount(0);
  await expect(old.getByTestId('planned-pick')).toHaveCount(2);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(1);
});
