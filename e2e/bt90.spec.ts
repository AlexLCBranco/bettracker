// BT-90: the dutch helper's total stake starts at 1000, and a dutch made from it is staked 1000 in all.
import { expect, test } from './helpers';

test('BT-90: a new dutch starts at 1000', async ({ page }) => {
  await page.goto('/betting-tool');
  await page.evaluate(() => localStorage.removeItem('bettracker.dutching'));
  await page.reload();
  await expect(page.getByLabel('Total stake')).toHaveValue('1000');
  await page.getByLabel('Selection 1 odds').fill('2');
  await page.getByLabel('Selection 2 odds').fill('2');
  // the split stakes follow from the 1000
  await expect(page.getByText('R$ 500,00').first()).toBeVisible();
});
