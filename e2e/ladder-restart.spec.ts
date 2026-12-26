// A dead ladder's planned picks start a new one: the pick chosen is its first bet, the others are planned on it.
import { betsTagged, createBet, expect, openFinished, saved, test } from './helpers';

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
  await expect(old.getByTestId('ladder-after')).toContainText('If it had kept going');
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

test('a lost ladder keeps going on paper: picks added, settled and undone, in no total', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} first`, stake: 20, odds: 4, result: 'lost', money: 'hypothetical', rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: 150, taken: false } });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/ladders');
  const row = page.locator(`[data-rollover-id="${tag}-l"]`);
  const after = row.getByTestId('ladder-after');
  await openFinished(page, `${tag}-l`);
  await after.getByTestId('after-add').click();
  await expect(after.getByTestId('after-text')).toContainText('Had that rung won, H$ 80,00');
  const form = after.getByTestId('plan-form');
  for (const [name, odds] of [['Pacers ML', '2'], ['Rockets ML', '1.5'], ['Knicks ML', '3']]) {
    await form.getByLabel('Planned pick').fill(`${tag} ${name}`);
    await form.getByLabel('Planned odds').fill(odds!);
    await form.getByRole('button', { name: 'Add', exact: true }).click();
  }
  await form.getByRole('button', { name: 'Close' }).click();
  const picks = after.getByTestId('planned-pick');
  await expect(picks).toHaveCount(3);
  await expect(picks.nth(1)).toContainText('Rung 3');
  await expect(picks.nth(1).getByTestId('after-amount')).toHaveText('→ H$ 240,00');
  await expect(after.getByTestId('after-text')).toHaveText('H$ 720,00 if it all wins (odds 36.00)');

  await picks.nth(0).getByRole('button', { name: 'Won' }).click();
  await expect(picks.nth(0).getByRole('button', { name: 'Start new ladder' })).toHaveCount(0);
  await expect(after.getByTestId('after-text')).toContainText('It would be at H$ 160,00');
  if (process.env.SHOT) await row.screenshot({ path: process.env.SHOT });
  await picks.nth(1).getByRole('button', { name: 'Lost' }).click();
  await expect(after.getByTestId('after-text')).toHaveText(`It would have died on ${tag} Rockets ML anyway, with H$ 160,00 on it · goal of H$ 150,00 reached with ${tag} Pacers ML`);
  await expect(picks.nth(2)).toHaveAttribute('data-state', 'after');
  // the ladder itself is untouched
  await expect(row).toHaveAttribute('data-outcome', 'lost');
  await expect(row.getByTestId('rollover-odds')).toHaveText('4.00');
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.ladder!.planned!.map((p) => p.result)).toEqual(['won', 'lost', undefined]);

  await page.reload();
  await openFinished(page, `${tag}-l`);
  await expect(picks.nth(1)).toHaveAttribute('data-state', 'lost');
  await picks.nth(1).getByRole('button', { name: 'Lost' }).click();
  await expect(picks.nth(1)).toHaveAttribute('data-state', 'open');
  await page.keyboard.press('Control+z');
  await expect(picks.nth(1)).toHaveAttribute('data-state', 'lost');
  await picks.nth(1).getByRole('button', { name: 'Lost' }).click();

  // the picks still to play start a new one; the settled one stays here
  await after.getByTestId('place-all').click();
  const box = page.getByRole('dialog', { name: 'New bet' });
  await expect(box.getByLabel('Odds', { exact: true })).toHaveValue('4.5');
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(box).toBeHidden();
  await expect(picks).toHaveCount(1);
  await expect(picks).toContainText('Pacers ML');
  await saved(page);
});
