// BT-259: every amount on the Betting Tool is in the dutch's own kind of money: an H$ one says "R$" nowhere.
import { expect, test } from './helpers';

test('BT-259: an H$ dutch shows no R$ on the Betting Tool, nor in Target odds or the log window', async ({ page }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('H$100');
  await page.getByLabel('Selection 1 odds').fill('3');
  await page.getByLabel('Selection 2 odds').fill('1.8');
  const main = page.getByRole('main');
  await expect(page.getByTestId('outcome-returns').first()).toHaveText(/^H\$\s0,00$/);
  await expect(page.getByTestId('outcome-profit').first()).toHaveText(/^-H\$\s100,00$/);
  await expect(main).not.toContainText('R$');

  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await expect(dialog.getByTestId('outcome-table')).toContainText('H$');
  await expect(dialog.getByTestId('outcome-table')).not.toContainText('R$');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Target odds' }).click();
  await page.getByLabel('Target combined odds').fill('1.5');
  await page.getByLabel('Selection 2 odds').fill('');
  await expect(page.getByTestId('target-stake').first()).toContainText('H$');
  await expect(main).not.toContainText('R$');

  // real money still says R$
  await page.getByLabel('Total stake').fill('R$100');
  await expect(page.getByTestId('target-stake').first()).toContainText('R$');
  await expect(main).not.toContainText('H$');
});
