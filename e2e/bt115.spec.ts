// BT-115: a dutch starts with a total stake of 1 unit of its money; a typed stake is never overwritten.
import { betsTagged, expect, test } from './helpers';
import type { APIRequestContext } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

let original: UnitSettings | null = null;
const getUnits = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = await getUnits(request);
  await putUnits(request, { unitSizes: { ...original.unitSizes, real: 100, hypothetical: 1000 }, offered: [...new Set([...original.offered, 'real' as const, 'hypothetical' as const])] });
});
test.afterEach(async ({ request }) => {
  if (original) await putUnits(request, original);
});

test('BT-115: Log dutch opens at 1u, splits it at once, follows the Money; a typed 100 stays', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.evaluate(() => localStorage.removeItem('bettracker.dutching'));
  await page.reload();
  await expect(page.getByLabel('Total stake')).toHaveValue('1u');
  await page.getByLabel('Selection 1 name').fill('A');
  await page.getByLabel('Selection 1 odds').fill('2');
  await page.getByLabel('Selection 2 name').fill('B');
  await page.getByLabel('Selection 2 odds').fill('3');

  await page.getByRole('button', { name: 'Log as bets' }).click();
  let dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Money').selectOption('hypothetical');
  await expect(dialog.getByLabel('Total stake')).toHaveValue('1u');
  await expect(dialog.getByTestId('total-stake-preview')).toHaveText(/^1u = H\$\s1\.000,00$/);
  await expect(dialog.getByTestId('dutch-split-stake').getByTestId('money')).toHaveText([/H\$\s600,00/, /H\$\s400,00/]);
  // another money: the same 1u, at that money's unit
  await dialog.getByLabel('Money').selectOption('real');
  await expect(dialog.getByTestId('total-stake-preview')).toHaveText(/^1u = R\$\s100,00$/);
  await expect(dialog.getByTestId('dutch-split-stake')).toHaveText(['R$ 60,00', 'R$ 40,00']);
  await dialog.getByLabel('Game(s)').fill(`${tag} game`);
  await dialog.getByLabel('Game(s)').press('Enter');
  await dialog.getByLabel('Market(s)').fill('Moneyline');
  await dialog.getByLabel('Market(s)').press('Enter');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.money, b.stake]).sort()).toEqual([
    ['real', 40],
    ['real', 60],
  ]);

  // the next dutch starts at 1u again; a typed stake is kept when the money changes
  await expect(page.getByLabel('Total stake')).toHaveValue('1u');
  await page.getByLabel('Selection 1 odds').fill('2');
  await page.getByLabel('Selection 2 odds').fill('3');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Total stake').fill('100');
  await dialog.getByLabel('Money').selectOption('hypothetical');
  await expect(dialog.getByLabel('Total stake')).toHaveValue('100');
  await expect(dialog.getByTestId('dutch-split-stake').getByTestId('money')).toHaveText([/H\$\s60,00/, /H\$\s40,00/]);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
});
