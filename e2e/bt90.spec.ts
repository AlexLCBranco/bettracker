// BT-90: the dutch helper's total stake starts at 1000 where its money has no unit size (BT-115: 1u where it has one).
import { expect, test } from './helpers';
import type { APIRequestContext } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

let original: UnitSettings | null = null;
const getUnits = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = await getUnits(request);
  await putUnits(request, { ...original, unitSizes: { real: null, bonus: null, hypothetical: null } });
});
test.afterEach(async ({ request }) => {
  if (original) await putUnits(request, original);
});

test('BT-90: a new dutch starts at 1000 when its money has no unit size', async ({ page }) => {
  await page.goto('/betting-tool');
  await page.evaluate(() => localStorage.removeItem('bettracker.dutching'));
  await page.reload();
  await expect(page.getByLabel('Total stake')).toHaveValue('1000');
  await page.getByLabel('Selection 1 odds').fill('2');
  await page.getByLabel('Selection 2 odds').fill('2');
  // the split stakes follow from the 1000 (in the money of the last bet: R$ or H$)
  await expect(page.getByText(/[RH]\$\s500,00/).first()).toBeVisible();
});
