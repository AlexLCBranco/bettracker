// BT-291: "why (optional)" on a planned pick: shown whole under it, and the bet's Pre note once placed.
import { betsTagged, createBet, expect, saved, test } from './helpers';
import { clearPlans, plansOf } from './plans';

test('plan a pick with a why, change it, place it: the bet has the note', async ({ page, request, tag }) => {
  try {
    await page.goto('/?tab=planned');
    const rows = page.getByTestId('planned-bet').filter({ hasText: tag });
    const form = page.getByTestId('plan-line').getByTestId('plan-form');
    const why = `they always score late and the other side is missing both center backs, ${'so '.repeat(40)}yes`;
    await form.getByLabel('Planned pick').fill(`${tag} chelsea g`);
    await form.getByLabel('Planned why').fill('first idea');
    await form.getByLabel('Planned why').press('Enter');
    await expect(rows.getByTestId('planned-reason')).toHaveText('first idea');
    await expect(form.getByLabel('Planned why')).toHaveValue('');

    // changed: the box has it
    await rows.getByRole('button', { name: `${tag} chelsea g`, exact: true }).click();
    const change = page.getByTestId('bet-table').getByTestId('plan-form').nth(1);
    await expect(change.getByLabel('Planned why')).toHaveValue('first idea');
    await change.getByLabel('Planned why').fill(why);
    await change.getByRole('button', { name: 'Save' }).click();
    const shown = rows.getByTestId('planned-reason');
    await expect(shown).toHaveText(why);
    expect(await shown.evaluate((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e).textOverflow !== 'ellipsis')).toBe(true);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-291.png` });
    await saved(page);
    expect((await plansOf(request, tag))[0]).toMatchObject({ why });

    await rows.getByRole('button', { name: 'Place', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await expect(dialog.getByLabel('Pre note')).toHaveValue(why);
    await dialog.getByLabel('Stake').fill('10');
    await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await saved(page);
    expect((await betsTagged(request, tag))[0]).toMatchObject({ preAnalysis: why });
  } finally {
    await clearPlans(request, tag);
  }
});

test('on a ladder: the why shows under the pick, and goes on the rung it is placed on', async ({ page, request, tag }) => {
  await createBet(request, { stake: 10, odds: 1.5, result: 'pending', betText: `${tag} first`, rolloverId: `l-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false, planned: [{ id: 'p1', selection: `${tag} jokic ast`, odds: 1.8, date: '', why: 'no Murray tonight' }] } });
  await page.goto('/ladders');
  const plan = page.getByTestId('ladder-plan').filter({ hasText: tag });
  await expect(plan.getByTestId('planned-why')).toHaveText('no Murray tonight');
  await plan.getByRole('button', { name: 'Place as leg' }).click();
  await page.getByTestId('add-leg-form').getByRole('button', { name: 'Add leg' }).click();
  await expect(plan.getByTestId('planned-pick')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ preAnalysis: `${tag} jokic ast: no Murray tonight` });
});
