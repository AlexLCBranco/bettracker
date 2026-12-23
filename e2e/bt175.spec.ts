// BT-175: each day's header has its own "Swing" switch; "Show total swing" is over them all and leaves them as they were.
import type { Page } from '@playwright/test';
import { createBet, expect, rowMenu, test } from './helpers';

const [ONE, TWO] = ['2000-05-17', '2000-05-18'];
const day = (page: Page, date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`);
const swingSwitch = (page: Page, date: string) => day(page, date).getByRole('switch', { name: 'Swing' });

for (const width of [1600, 1280])
  test(`BT-175: at ${width}px a day's switch shows its swing only; the top one shows every day's and hands back`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const date of [ONE, TWO])
      for (const [name, result] of [['won', 'won'], ['lost', 'lost']]) await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${name} ${date}`, stake: 100, odds: 2, result });
    await page.goto('/');
    await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(page.getByTestId('bet-row')).toHaveCount(4);
    const row = (name: string, date: string) => page.getByTestId('bet-row').filter({ hasText: `${tag} ${name} ${date}` });
    const swings = page.getByTestId('swing');
    const total = page.getByLabel('Show total swing');
    for (const date of [ONE, TWO]) await expect(swingSwitch(page, date)).not.toBeChecked();
    const band = async (date: string) => (await day(page, date).getByTestId('day-band').boundingBox())!.height;
    const height = await band(ONE);

    // one day: its rows and its net, not the other day's nor the period's
    await swingSwitch(page, ONE).click();
    await expect(swingSwitch(page, ONE)).toBeChecked();
    await expect(swingSwitch(page, TWO)).not.toBeChecked();
    await expect(row('won', ONE).getByTestId('swing')).toContainText('+R$ 200,00');
    await expect(row('lost', ONE).getByTestId('swing')).toContainText('-R$ 200,00');
    await expect(swings).toHaveCount(2);
    await expect(day(page, ONE).getByTestId('day-swing')).toBeVisible();
    await expect(page.getByTestId('day-swing')).toHaveCount(1);
    await expect(page.getByTestId('period-swing')).toHaveCount(0);
    await expect(total).not.toBeChecked();
    // the band keeps its one height, and the switch is the last thing in it
    expect(await band(ONE)).toBe(height);
    const at = (await swingSwitch(page, ONE).boundingBox())!;
    const text = (await day(page, ONE).getByTestId('day-swing').boundingBox())!;
    const box = (await day(page, ONE).getByTestId('day-band').boundingBox())!;
    expect(at.x).toBeGreaterThanOrEqual(text.x + text.width);
    expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-swing-${width}.png` });

    // everywhere
    await total.check();
    for (const date of [ONE, TWO]) await expect(swingSwitch(page, date)).toBeChecked();
    await expect(swings).toHaveCount(4);
    await expect(page.getByTestId('day-swing')).toHaveCount(2);
    await expect(page.getByTestId('period-swing')).toBeVisible();

    // off again: the day turned on by hand still is
    await total.uncheck();
    await expect(swingSwitch(page, ONE)).toBeChecked();
    await expect(swingSwitch(page, TWO)).not.toBeChecked();
    await expect(swings).toHaveCount(2);

    // the heading's right-click does the same
    await rowMenu(day(page, TWO), 'Show swing', day(page, TWO).getByTestId('day-label'));
    await expect(swings).toHaveCount(4);
    await rowMenu(day(page, TWO), 'Hide swing', day(page, TWO).getByTestId('day-label'));
    await expect(swings).toHaveCount(2);

    // not remembered
    await page.reload();
    await expect(page.getByTestId('day-swing-switch').first()).toBeVisible();
    await expect(page.locator('[data-testid=day-swing-switch][aria-checked=true]')).toHaveCount(0);
  });
