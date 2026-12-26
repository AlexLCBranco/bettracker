// 2026-12-05: the New bet form opens with the stake at 1u when the money type has a unit size; typing replaces it.
import { betsTagged, expect, test } from './helpers';
import type { APIRequestContext } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

test.describe.configure({ mode: 'serial' });

let original: UnitSettings | null = null;
const units = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = await units(request);
  await putUnits(request, { unitSizes: { ...original.unitSizes, hypothetical: 100, real: null }, offered: [...new Set([...original.offered, 'hypothetical' as const, 'real' as const])] });
});
test.afterEach(async ({ request }) => {
  if (original) await putUnits(request, original);
});

test('stake starts at 1u, follows the money type, saves one unit', async ({ page, request, tag }) => {
  await page.goto('/history');
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Money').selectOption('hypothetical');
  await expect(dialog.getByLabel('Stake')).toHaveValue('1u');
  await dialog.getByLabel('Money').selectOption('real');
  await expect(dialog.getByLabel('Stake')).toHaveValue('');
  await dialog.getByLabel('Money').selectOption('hypothetical');
  await expect(dialog.getByLabel('Stake')).toHaveValue('1u');
  await dialog.getByLabel('Odds', { exact: true }).fill('2');
  await dialog.getByLabel('Bet text').fill(`${tag} default`);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.stake)).toEqual([100]);
});

test('a slow first load: the stake still becomes 1u, ready to be typed over, and a stake typed meanwhile stays', async ({ page }) => {
  let go = () => {};
  const open = async () => {
    const wait = new Promise<void>((r) => (go = r));
    await page.route('**/api/units', async (route) => {
      await wait;
      await route.continue();
    });
    await page.goto('/history');
    await page.getByRole('button', { name: 'Full form' }).click();
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await dialog.getByLabel('Money').selectOption('hypothetical');
    return dialog.getByLabel('Stake');
  };
  let stake = await open();
  await expect(stake).toHaveValue('');
  await stake.focus();
  go();
  await expect(stake).toHaveValue('1u');
  await page.keyboard.type('25');
  await expect(stake).toHaveValue('25');

  await page.unroute('**/api/units');
  stake = await open();
  await stake.fill('3');
  const loaded = page.waitForResponse('**/api/units');
  go();
  await loaded;
  // the hint reads the unit size, so it shows once that has loaded
  await expect(page.getByRole('dialog', { name: 'New bet' })).toContainText('0,03u');
  await page.keyboard.type('0');
  await expect(stake).toHaveValue('30');
});
