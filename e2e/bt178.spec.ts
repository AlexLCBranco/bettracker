// BT-178: under a bet's notes in the rail: his record on that market.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';

test('BT-178: a bet shows his record on its market; a square opens that bet; a first-time market says so', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  const make = (market: string, over: Record<string, unknown>, date = DAY) =>
    createBet(request, { placedDate: date, gameDate: date, stake: 100, odds: 2, unitSize: 100, betText: `${tag} ${market}`, legs: [{ sport: 'NBA', market: `${tag} ${market}`, selection: 'Jenkins 6 ass', odds: 2, result: over.result ?? 'pending' }], ...over });
  // older than the period the page opens on: the square still shows it
  const old = await make('assists', { result: 'lost' }, '2026-03-02');
  await make('assists', { result: 'won', odds: 2.5 }, '2026-10-21');
  const open = await make('assists', {});
  const alone = await createBet(request, { placedDate: DAY, gameDate: DAY, betText: `${tag} new`, legs: [{ sport: 'NBA', market: `${tag} new`, selection: `${tag}`, odds: 2 }] });
  await page.goto('/');
  const click = (id: string) => page.locator(`tr[data-key="bet:${id}"] [data-col=profit]`).click();

  await click(open.id);
  const market = page.locator('[data-testid=rail-record][data-kind=market]');
  await expect(market).toContainText(`${tag} assists · NBA`);
  await expect(market).toContainText('2 bets');
  await expect(market).toContainText('1–1');
  await expect(market).toContainText('50');
  await expect(market.getByTestId('rail-record-net')).toHaveText('+0,5u');
  await expect(page.locator('[data-testid=rail-record][data-kind=subject]')).toContainText('Jenkins · NBA');
  const squares = market.getByTestId('rail-record-bet');
  await expect(squares).toHaveCount(2);
  await expect(squares.first()).toHaveAttribute('data-tone', 'win');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-178.png` });

  await squares.nth(1).click();
  await expect(page.locator(`tr[data-key="bet:${old.id}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('rail-result')).toContainText('Lost');
  await page.goBack();
  await expect(page.getByTestId('rail-to-win')).toBeVisible();

  await click(alone.id);
  await expect(market).toContainText('First bet on this market');
  await expect(squares).toHaveCount(0);
});
