// BT-261: the panel at the right has buttons to today's NBA Slate and football Slate. No test opens them.
import { expect, test } from './helpers';

test('BT-261: "NBA Slate", "Football Slate", "Nightly" and (BT-379) "databallr" are buttons with today’s address', async ({ page }) => {
  // 03:00 on the 23rd is still the 22nd's night
  await page.clock.setFixedTime(new Date('2026-10-23T03:00:00-03:00'));
  // the narrowest window that has the panel
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');
  const links = page.getByTestId('rail-links').getByRole('link');
  await expect(links).toHaveText(['NBA Slate ↗', 'Football Slate ↗', 'Nightly ↗', 'databallr ↗']);
  const urls = ['https://gauntlet-home.vercel.app/calendar?view=league&layout=slate&on=2026-10-22', 'https://gauntlet-home.vercel.app/football?day=2026-10-22&date=2026-10-22', 'https://nba-nightly.vercel.app/', 'https://databallr.com/live/2026-10-22'];
  const panel = (await page.getByTestId('day-rail').boundingBox())!;
  for (const [i, url] of urls.entries()) {
    const a = links.nth(i);
    await expect(a).toHaveAttribute('href', url);
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(a).toHaveCSS('border-top-width', '1px');
    // whole inside the panel; a wider font may put the last one on a second line
    const box = (await a.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(panel.x);
    expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
  }
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-bt261.png` });
});
