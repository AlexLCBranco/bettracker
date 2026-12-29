// BT-314: a day opened from the Calendar is one line per bet, the result first, by start time; "Cards" is one click away.
import type { Page } from '@playwright/test';
import { createBet, expect, test, viewMenu } from './helpers';

// the schedule fixture's 2026-10-22: Cavaliers @ 76ers (20:00 in Brazil) and Nuggets @ Thunder (22:30)
const DAY = '2026-10-22';
const EARLY = 'Cavaliers @ 76ers';
const LATE = 'Nuggets @ Thunder';
const leg = (selection: string, game: string, result = 'pending') => ({ selection, game, sport: 'Basketball', market: 'Moneyline', odds: 2, result });

const openDay = async (page: Page) => {
  await page.goto('/analytics?tab=calendar&month=2026-10');
  await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  await expect(page.getByTestId('day-panel')).toBeVisible();
};

for (const width of [1366, 1920])
  test(`BT-314: rows by start time, the order, the switch and the folds, at ${width}px`, async ({ page, request, tag }) => {
    test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
    await page.setViewportSize({ width, height: 800 });
    await page.clock.setFixedTime(new Date(`${DAY}T21:00:00-03:00`));
    const day = { placedDate: DAY, gameDate: DAY, stake: 100 };
    const long = `${tag} early with a much longer text so this line wraps onto more lines than the others and nothing is cut`;
    await createBet(request, { ...day, betText: long, result: 'won', legs: [leg('Cavs ML', EARLY, 'won')] });
    const du = `du-${tag}`;
    for (const [n, result] of [['a', 'won'], ['b', 'lost']] as const) await createBet(request, { ...day, dutchId: du, betText: `${tag} split ${n}`, odds: 3, result, legs: [{ ...leg(`${tag} split ${n}`, LATE, result), odds: 3 }] });
    const ro = `ro-${tag}`;
    const ladder = { goal: null, goalRungs: null };
    await createBet(request, { ...day, betText: `${tag} rung 1`, rolloverId: ro, ladder, result: 'won', legs: [leg('Thunder ML', LATE, 'won')] });
    await createBet(request, { ...day, betText: `${tag} rung 2`, rolloverId: ro, ladder, stake: 200, legs: [leg('Nuggets +20.5', LATE)] });
    await createBet(request, { ...day, betText: `${tag} cashed`, result: 'cash-out', cashout: 80, situation: 'live', legs: [leg('x', '')] });
    const lost = await createBet(request, { ...day, betText: `${tag} lost`, result: 'lost', legs: [leg('76ers ML', EARLY, 'lost')] });

    await page.goto('/analytics');
    await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
    await page.keyboard.press('Escape');
    await openDay(page);
    const panel = page.getByTestId('day-panel');
    const keys = () => panel.getByTestId('panel-row').evaluateAll((els) => els.map((e) => e.textContent!));
    const row = (text: string) => panel.getByTestId('panel-row').filter({ hasText: text });
    const order = panel.getByTestId('day-order');
    const pick = async (name: string) => {
      await order.click();
      await page.getByRole('menuitemradio', { name, exact: true }).click();
      await expect(panel).toBeVisible();
    };

    // rows, earliest game first, no start last
    await expect(panel.getByTestId('panel-card')).toHaveCount(0);
    await expect(order).toHaveText('Order: by start time');
    await expect(panel.getByTestId('panel-row')).toHaveCount(5);
    const at = await keys();
    expect(at[0]).toContain(`${tag} lost`);
    expect(at[1]).toContain(long);
    expect(at[4]).toContain(`${tag} cashed`);
    // the result is the first word, and what it made is there
    await expect(row(`${tag} lost`).locator('[data-col=result]')).toHaveText('Lost');
    await expect(row(`${tag} lost`).getByTestId('card-net')).toHaveText(/^-R\$\s100,00$/);
    await expect(row(`${tag} lost`).getByTestId('panel-row-when')).toHaveText('Thu 22 Oct · started 20:00');
    await expect(row('Ladder ×2').locator('[data-col=result]').first()).toHaveText(/^Alive R\$\s200,00$/);
    await expect(row(`${tag} cashed`).getByTestId('card-cashout')).toHaveText(/^Cashed out R\$\s80,00$/);
    await expect(row(`${tag} cashed`).getByTestId('card-net')).toHaveText(/^-R\$\s20,00$/);
    // the columns line up, and nothing is cut or runs past its row
    for (const col of ['result', 'bet', 'game', 'odds', 'stake', 'net']) {
      const lefts = await panel.locator(`[data-testid=panel-line] > [data-col=${col}]`).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
      expect(new Set(lefts).size, col).toBe(1);
    }
    const cut = () => panel.locator('[data-testid=panel-line] > *, [data-testid=panel-piece] > *').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent));
    expect(await cut()).toEqual([]);
    expect(await page.getByTestId('panel-scroll').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${width}-rows.png` });

    // a line opens what is in it, and closes it
    await expect(panel.getByTestId('panel-piece')).toHaveCount(0);
    await row('Dutch').getByTestId('panel-line').click();
    await expect(row('Dutch').getByTestId('panel-piece')).toHaveCount(2);
    await row('Ladder ×2').getByTestId('panel-fold').click();
    await expect(row('Ladder ×2').getByTestId('panel-piece')).toHaveCount(2);
    await expect(row('Ladder ×2').getByTestId('ladder-board')).toBeVisible();
    expect(await cut()).toEqual([]);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${width}-open.png` });
    await row('Dutch').getByTestId('panel-line').click();
    await expect(row('Dutch').getByTestId('panel-piece')).toHaveCount(0);

    // the order: by game has its headings; live first; its own choice, not the Bets page's
    await pick('By game');
    await expect(panel.getByTestId('game-heading-name')).toHaveText([/76ers/, /Thunder/, 'No game']);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${width}-game.png` });
    await pick('Live first');
    expect((await keys())[0]).toContain(`${tag} cashed`);
    await expect(panel.getByTestId('game-heading')).toHaveCount(0);

    // the switch: the cards as they were, without the order; both kept
    await panel.getByRole('radio', { name: 'Cards' }).click();
    await expect(panel.getByTestId('panel-card')).toHaveCount(5);
    await expect(order).toHaveCount(0);
    await page.reload();
    await openDay(page);
    await expect(panel.getByTestId('panel-card')).toHaveCount(5);
    await panel.getByRole('radio', { name: 'Rows' }).click();
    await expect(order).toHaveText('Order: live first');
    await page.reload();
    await openDay(page);
    await expect(order).toHaveText('Order: live first');
    expect((await keys())[0]).toContain(`${tag} cashed`);

    // the arrow at the end opens the bet on the Bets page, whose own order is untouched
    await row(`${tag} lost`).getByTestId('panel-row-open').click();
    await expect(page.locator(`[data-testid=bet-row][data-bet-id="${lost.id}"]`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('day-order').first()).toHaveText('Order: as added');
  });
