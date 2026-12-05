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
  await dialog.getByLabel('Odds').fill('2');
  await dialog.getByLabel('Bet text').fill(`${tag} default`);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.stake)).toEqual([100]);
});
