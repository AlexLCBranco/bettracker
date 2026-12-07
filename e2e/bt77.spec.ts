// BT-77: the odds converter in the top bar.
import { expect, test } from './helpers';

test('BT-77: type -210 in the top bar and read 1.48; several at once; O jumps in, Esc clears; on every page', async ({ page }) => {
  await page.goto('/');
  const box = page.getByTestId('odds-box');
  const out = page.getByTestId('odds-readout');
  const bar = page.locator('header');
  const height = (await bar.boundingBox())!.height;
  await expect(out).toHaveCount(0);

  // O jumps to it; the readout follows the typing, no Enter
  await page.locator('body').click({ position: { x: 5, y: 400 } });
  await page.keyboard.press('o');
  await expect(box).toBeFocused();
  await page.keyboard.type('-210');
  await expect(out).toHaveText('1.48 Semi');
  await page.keyboard.type('; 1,25');
  await expect(out).toHaveText('1.48 × 1.25 = 1.85 Shot');
  // the top bar keeps its height
  expect((await bar.boundingBox())!.height).toBe(height);

  // Esc clears and leaves the box
  await page.keyboard.press('Escape');
  await expect(box).toHaveValue('');
  await expect(box).not.toBeFocused();
  await expect(out).toHaveCount(0);

  // decimal: the American form too; listed under "?"
  await box.fill('1.48');
  await expect(out).toHaveText('1.48 Semi · -208');
  await box.fill('nope');
  await expect(out).toHaveText('Cannot read "nope"');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByText('Odds converter (top bar)')).toBeVisible();

  // on the other pages too
  await page.goto('/analytics');
  await page.getByTestId('odds-box').fill('+150');
  await expect(page.getByTestId('odds-readout')).toHaveText('2.50 Shot');
});
