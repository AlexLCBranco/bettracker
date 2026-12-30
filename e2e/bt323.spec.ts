// BT-323: pointing at the day's "At stake" or "If all win" lists the bets behind the number; a click on one opens it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const GAME = 'Nuggets @ Thunder';

test('BT-323: both numbers list their bets, the dutch says its case; a click opens a bet', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  const make = (name: string, over: Record<string, unknown> = {}) =>
    createBet(request, { placedDate: DAY, gameDate: DAY, stake: 100, odds: 1.9, legs: [{ selection: `${tag} ${name}`, game: GAME, sport: 'NBA', market: '', odds: 1.9, result: 'pending' }], ...over });
  const solo = await make('solo');
  await make('over', { dutchId: `du-${tag}`, stake: 10, odds: 3 });
  await make('under', { dutchId: `du-${tag}`, stake: 10, odds: 3 });
  await make('done', { result: 'won' });
  await page.goto('/');

  const money = page.locator('[data-testid=rail-money-line][data-money=real]');
  const [stake, all] = [money.getByTestId('rail-stake'), money.getByTestId('rail-all-win')];
  await expect(all).toHaveText(/130,00/);
  const lines = page.getByTestId('stake-line');
  await stake.hover();
  const popup = page.getByRole('dialog', { name: 'Bets at stake' });
  await expect(popup).toContainText(GAME);
  await expect(popup.getByTestId('stake-line')).toHaveText([/over.*@ 3\.00.*10,00/, /under.*10,00/, /solo.*@ 1\.90.*100,00/]);
  await expect(popup).not.toContainText('every side');

  // the other number's own list
  await all.hover();
  const win = page.getByRole('dialog', { name: 'If all win' });
  await expect(win).toContainText('Dutches are counted with every side winning.');
  await expect(win.getByTestId('stake-note')).toHaveText(/both sides win: \+.*40,00/);
  await expect(lines).toHaveText([/over.*\+.*20,00/, /under.*\+.*20,00/, /solo.*\+.*90,00/]);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-323.png` });
  await page.mouse.move(400, 700);
  await expect(win).toHaveCount(0);

  // the keyboard: focus shows it, ↓ goes in, Esc comes back
  await stake.getByRole('button').focus();
  await page.keyboard.press('Tab');
  await expect(win).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('stake-bet').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(win).toHaveCount(0);
  await expect(all.getByRole('button')).toBeFocused();

  // a click keeps it, a click on a bet opens that bet
  await stake.click();
  await expect(popup).toHaveCount(1);
  await page.locator(`[data-testid=stake-bet][data-row="bet:${solo.id}"]`).click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator(`tr[data-key="bet:${solo.id}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('rail-name')).toContainText(`${tag} solo`);
});
