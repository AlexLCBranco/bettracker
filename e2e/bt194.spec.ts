// BT-194: Settings is a gear at the far right of the top bar, not a word in the row of pages.
import { expect, test } from './helpers';

test('BT-194: the row of pages has no "Settings"; the gear is last in the bar, opens the page and is marked there', async ({ page }) => {
  await page.goto('/');
  const gear = page.getByRole('banner').getByRole('link', { name: 'Settings' });
  await expect(gear).toHaveAttribute('title', 'Settings');
  await expect(gear).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation').getByText('Settings')).toHaveCount(0);
  const at = (await gear.boundingBox())!;
  const nav = (await page.getByRole('navigation').boundingBox())!;
  expect(at.x).toBeGreaterThanOrEqual(nav.x + nav.width);
  expect(at.x + at.width).toBeLessThanOrEqual(1600);
  expect(at.x + at.width).toBeGreaterThan(1600 - 40);

  await gear.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await expect(gear).toHaveAttribute('aria-current', 'page');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-194.png`, clip: { x: 900, y: 0, width: 700, height: 120 } });
});
