// BT-79: "Place this bet" on the top bar's Odds box opens New bet with those odds. Nothing is saved.
import { expect, test } from './helpers';

test('BT-79: "Place this bet" (and Enter) opens New bet with the odds typed; nothing is saved; works from another page', async ({ page, request }) => {
  const count = async () => ((await (await request.get('/api/bets')).json()) as unknown[]).length;
  const before = await count();
  await page.goto('/');
  const box = page.getByTestId('odds-box');
  const place = page.getByTestId('odds-place');
  const form = page.getByRole('dialog', { name: 'New bet' });
  const bar = page.locator('header');
  const height = (await bar.boundingBox())!.height;

  // no button while the box is empty or cannot be read
  await expect(place).toHaveCount(0);
  await box.fill('nope');
  await expect(page.getByTestId('odds-readout')).toHaveText('Cannot read "nope"');
  await expect(place).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(form).toHaveCount(0);

  // the button: New bet opens with 1.48, the box is cleared, the top bar kept its height
  await box.fill('-210');
  await expect(page.getByTestId('odds-readout')).toHaveText('1.48 Semi');
  await expect(place).toHaveText('Place this bet');
  expect((await bar.boundingBox())!.height).toBe(height);
  await place.click();
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('1.48');
  await expect(box).toHaveValue('');
  await expect(page.getByTestId('odds-readout')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);

  // Enter does the same; several odds give their product
  await box.fill('-210; 1,25');
  await box.press('Enter');
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('1.85');
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);

  // from another page: it goes to Bets and opens the form there
  await page.goto('/analytics');
  await page.getByTestId('odds-box').fill('+150');
  await page.getByTestId('odds-place').click();
  await expect(page).toHaveURL(/\/bets$/);
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('2.50');
  await page.keyboard.press('Escape');

  // listed under "?", and nothing was saved
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByText('Enter opens New bet with them')).toBeVisible();
  expect(await count()).toBe(before);
});
