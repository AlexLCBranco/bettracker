// BT-181: the Planned tab's own line to plan a bet.
import { expect, saved, test } from './helpers';
import { clearPlans, plansOf } from './plans';

test.afterEach(async ({ request, tag }) => clearPlans(request, tag));

test('type a pick on the Planned tab, Enter, and a second one right after without a click', async ({ page, request, tag }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00-03:00'));
  await page.goto('/?tab=planned');
  const line = page.getByTestId('plan-line');
  const pick = line.getByLabel('Planned pick');
  const rows = page.getByTestId('planned-bet').filter({ hasText: tag });
  const count = async () => Number(await page.getByTestId('planned-tab-count').innerText());
  // there with nothing planned too, and it does not take the cursor by itself
  await expect(pick).toBeVisible();
  await expect(pick).not.toBeFocused();
  await expect(line.getByLabel('Planned game day')).toHaveValue('15/12/2026');
  await expect(line.getByRole('button', { name: 'Close' })).toHaveCount(0);

  await pick.click();
  await page.keyboard.type(`${tag} Lakers ML`);
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(1);
  await expect(pick).toHaveValue('');
  const before = await count();
  await page.keyboard.type(`${tag} Suns ML`);
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(2);
  expect(await count()).toBe(before + 1);
  await saved(page);
  expect((await plansOf(request, tag)).map((p) => [p.odds, p.date])).toEqual([[null, '2026-12-15'], [null, '2026-12-15']]);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-181.png` });

  // "+ Plan a bet" puts the cursor in this line, each time; no second form
  for (let i = 0; i < 2; i++) {
    await pick.blur();
    await page.getByRole('button', { name: '+ Plan a bet' }).click();
    await expect(pick).toBeFocused();
    await expect(page.getByTestId('plan-form')).toHaveCount(1);
  }
  // Esc empties it
  await page.keyboard.type('half');
  await page.keyboard.press('Escape');
  await expect(pick).toHaveValue('');
  await expect(pick).toBeVisible();
  // on another tab the line is not there
  await page.getByRole('tab', { name: /^All/ }).click();
  await expect(line).toHaveCount(0);
});
