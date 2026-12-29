// BT-296: with "Cash-outs don't count" on, a bet that is cashed out leaves the mission by itself: Done goes back to Active.
import { createBet, expect, saved, test } from './helpers';

test('BT-296: a cashed-out bet stops counting, unless it is added by hand', async ({ page, request, tag }) => {
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const form = page.getByRole('dialog', { name: 'New mission' });
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('What to do').fill(`${tag} bet 50 for 25`);
  await form.getByLabel('Target', { exact: true }).fill('50');
  await form.getByLabel('Start').fill('01/01/2000');
  await form.getByLabel('End').fill('31/12/2099');
  await form.getByLabel('Reward', { exact: true }).fill('25');
  const tick = form.getByRole('checkbox', { name: "Cash-outs don't count" });
  await expect(tick).not.toBeChecked();
  await tick.check();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);

  const m = page.getByTestId('mission').filter({ hasText: tag });
  await expect(m).toContainText('Only: no cash-outs');
  const bet = await createBet(request, { betText: `${tag} bet`, book: tag, stake: 50, odds: 2 });
  await page.reload();
  await expect(m.getByTestId('mission-state')).toHaveText('Done');

  expect((await request.patch(`/api/bets/${bet.id}`, { data: { result: 'cash-out', cashout: 40 } })).ok()).toBe(true);
  await page.reload();
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s0,00 of R\$\s50,00/);

  // the hand wins over the rule
  await m.getByTestId('mission-bets-toggle').click();
  await m.getByLabel('Bet to add by hand').selectOption(bet.id);
  await m.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await saved(page);

  // the form remembers the tick, and without it a cash-out counts by the rule again
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit mission' });
  await expect(edit.getByRole('checkbox', { name: "Cash-outs don't count" })).toBeChecked();
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await m.getByTestId('mission-bet').getByRole('button', { name: 'take off' }).click();
  await m.getByTestId('mission-bet-removed').getByRole('button', { name: 'put back' }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await m.getByRole('button', { name: 'Edit mission' }).click();
  await edit.getByRole('checkbox', { name: "Cash-outs don't count" }).uncheck();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(m).not.toContainText('no cash-outs');
  await saved(page);
});
