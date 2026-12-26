// Planned picks: parked on a ladder, placed as a leg while it plays or as the next rung once it won; the goal from the row.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('plan picks, place one as a leg and one as the next rung, each undone in one step; set, change and remove the goal', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} first`, stake: 100, odds: 2, money: 'hypothetical', legs: [{ sport: 'NBA', selection: `${tag} first`, odds: 2 }], rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/ladders');
  const row = page.locator(`[data-rollover-id="${tag}-l"]`);
  const picks = row.getByTestId('planned-pick');

  await row.getByTestId('plan-add').click();
  const form = row.getByTestId('plan-form');
  await form.getByLabel('Planned pick').fill(`${tag} Pacers ML`);
  await form.getByLabel('Planned odds').fill('-122');
  await form.getByLabel('Planned game day').fill('03/01/2000');
  await form.getByRole('button', { name: 'Plan it' }).click();
  await expect(picks).toHaveCount(1);
  await form.getByLabel('Planned pick').fill(`${tag} Later`);
  await form.getByRole('button', { name: 'Plan it' }).click();
  await expect(picks).toHaveCount(2);
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(picks.nth(0)).toContainText(/Pacers ML.*@ 1\.82.*3 Jan 2000/);
  await expect(picks.nth(1)).toContainText('no odds yet');
  // counted nowhere
  await expect(row.getByTestId('rollover-odds')).toHaveText('2.00');
  await saved(page);
  await page.reload();
  await expect(picks).toHaveCount(2);

  // its odds are known now
  await picks.nth(1).getByRole('button', { name: `${tag} Later`, exact: true }).click();
  await form.getByLabel('Planned odds').fill('1.5');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByTestId('plan-outlook')).toContainText(/5\.46, pays H\$\s546,/);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // still playing: a leg, at the odds he really got
  await picks.nth(0).getByRole('button', { name: 'Place as leg' }).click();
  const leg = page.getByTestId('add-leg-form');
  await expect(leg.getByLabel('New leg', { exact: true })).toHaveValue(`${tag} Pacers ML`);
  await expect(leg.getByLabel('New leg game day')).toHaveValue('03/01/2000');
  await leg.getByLabel('New leg odds').fill('1.8');
  await leg.getByRole('button', { name: 'Add leg' }).click();
  await expect(leg.getByLabel('New leg', { exact: true })).toHaveValue('');
  await expect(picks).toHaveCount(1);
  await expect(row.getByTestId('rollover-odds')).toHaveText('3.60');
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.gameDate, b.legs.length, b.ladder!.planned?.length])).toEqual([['2000-01-03', 2, 1]]);
  await page.keyboard.press('Control+z');
  await expect(picks).toHaveCount(2);
  await expect(row.getByTestId('rollover-odds')).toHaveText('2.00');
  await saved(page);

  // won: the next rung
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await picks.nth(0).getByRole('button', { name: 'Place as next rung' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(dialog.getByLabel('Stake')).toHaveValue('200');
  await expect(dialog.getByLabel('Odds', { exact: true })).toHaveValue('1.82');
  await expect(dialog.getByLabel('Game date')).toHaveValue('03/01/2000');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row.getByTestId('type')).toHaveText('Ladder ×2');
  await expect(picks).toHaveCount(1);
  await saved(page);
  const two = await betsTagged(request, tag);
  expect(two.map((b) => b.ladder!.planned?.map((p) => p.selection))).toEqual([[`${tag} Later`], [`${tag} Later`]]);
  expect(two.find((b) => b.stake === 200)).toMatchObject({ betText: `${tag} Pacers ML`, gameDate: '2000-01-03', result: 'pending' });
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('type')).toHaveText('Ladder ×1');
  await expect(picks).toHaveCount(2);
  await picks.nth(1).getByRole('button', { name: /Remove planned/ }).click();
  await expect(picks).toHaveCount(1);

  // the goal: an amount, set, changed and removed from the row
  const goal = row.getByTestId('goal-editor');
  await row.getByTestId('goal-add').click();
  await expect(goal.getByLabel('Goal rungs')).toHaveCount(0);
  await goal.getByLabel('Goal amount').fill('800');
  await goal.getByRole('button', { name: 'Save goal' }).click();
  await expect(row.getByTestId('goal-bar')).toContainText(/H\$\s200,00 of H\$\s800,00 · 25%/);
  await expect(row.getByTestId('goal-add')).toHaveCount(0);
  await row.getByTestId('ladder-goal').click();
  await goal.getByLabel('Goal amount').fill('400');
  await goal.getByRole('button', { name: 'Save goal' }).click();
  await expect(row.getByTestId('goal-bar')).toContainText('50%');
  await row.getByTestId('ladder-goal').click();
  await goal.getByRole('button', { name: 'Remove goal' }).click();
  await expect(row.getByTestId('goal-bar')).toHaveCount(0);
  await expect(picks).toHaveCount(1);
  await saved(page);
});
