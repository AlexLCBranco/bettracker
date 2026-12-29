// BT-307: the builder shows every system side by side, priced, and one the mission would refuse cannot be taken.
import { addPicks, expect, newMission, test } from './helpers';

test('BT-307: a system that does not fit the mission says why and cannot be taken', async ({ page, tag }) => {
  const m = await newMission(page, tag, '50', async (form) => {
    await form.getByLabel('Minimum total odds').fill('3');
  });
  await m.getByRole('button', { name: 'Build', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Build the bets' });
  await expect(box.getByTestId('builder-problem')).toHaveText('Type two picks or more');
  await addPicks(box, [
    ['major-major', `${tag} barca ml`, '2'],
    ['major', `${tag} a ml`, '1.5'],
    ['major', `${tag} b ml`, '1.6'],
    ['major', `${tag} c ml`, '2'],
  ]);
  const line = (system: string) => box.locator(`[data-testid=builder-system][data-system=${system}]`);
  const radio = (system: string) => line(system).getByRole('radio');
  // the major-major is in every bet: nothing comes back when it alone loses
  await expect(line('anchor').getByRole('cell').nth(1)).toHaveText('3');
  await expect(line('anchor').getByRole('cell').last()).toHaveText(/^R\$\s0,00$/);
  await expect(line('pairs')).toContainText('1 of 6 under odds 3.00');
  await expect(radio('pairs')).toBeDisabled();
  // nor by a click on its line
  await line('pairs').click({ position: { x: 300, y: 10 } });
  await expect(box.getByTestId('builder-table')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Log the bets' })).toBeDisabled();

  await line('anchor').click({ position: { x: 300, y: 10 } });
  await expect(radio('anchor')).toBeChecked();
  await expect(box.getByTestId('builder-bet')).toHaveCount(3);
  await expect(box.getByRole('button', { name: 'Log the bets' })).toBeEnabled();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-307.png` });

  // a price that breaks a rule greys it again, its table still there to put it right
  const price = box.getByLabel(`Odds of ${tag} barca ml + ${tag} a ml`);
  await price.fill('2.8');
  await price.blur();
  await expect(line('anchor')).toHaveAttribute('data-refused', '');
  await expect(line('anchor')).toContainText('1 of 3 under odds 3.00');
  await expect(box.getByTestId('builder-miss')).toHaveText('under odds 3.00');
  await expect(box.getByRole('button', { name: 'Log the bets' })).toBeDisabled();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-307b.png` });
  await box.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(price).toHaveValue('3.00');
  await expect(box.getByRole('button', { name: 'Log the bets' })).toBeEnabled();
});
