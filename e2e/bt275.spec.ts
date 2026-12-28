// BT-275: a line of his record in the rail opens the bets it counts; a square on it opens that bet.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';

test('BT-275: click a record line: its bets, as many as it says; the last square: that bet', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  const make = (i: number, result: string, date = `2026-10-1${i}`) =>
    createBet(request, { placedDate: date, gameDate: date, stake: 100, odds: 2, unitSize: 100, result, betText: `${tag} pick ${i}`, legs: [{ sport: 'NBA', market: `${tag} assists`, selection: `Jenkins ${i} ass`, odds: 2, result }] });
  const past = [];
  for (const [i, r] of ['lost', 'won', 'lost', 'lost', 'won', 'lost', 'lost'].entries()) past.push(await make(i + 1, r));
  const open = await make(8, 'pending', DAY);
  await page.goto('/');
  await page.locator(`tr[data-key="bet:${open.id}"] [data-col=profit]`).click();
  const line = page.locator('[data-testid=rail-record][data-kind=market]');
  await expect(line).toContainText('7 bets');
  await expect(line).toHaveCSS('cursor', 'pointer');
  const size = (await line.boundingBox())!;
  const popup = page.getByTestId('bets-popup');
  const lines = popup.getByTestId('bets-popup-line');

  // anywhere on the line that is no square
  await line.getByTitle('Won – lost').click();
  await expect(lines).toHaveCount(7);
  await expect(popup.getByTestId('bets-popup-title')).toHaveText(`${tag} assists · NBA · 7 bets`);
  await expect(popup.getByTestId('bets-popup-total')).toContainText('2–5');
  await expect(popup.getByTestId('bets-popup-net')).toContainText('-3u');
  await expect(popup).toBeInViewport({ ratio: 1 });
  expect((await line.boundingBox())!.height).toBe(size.height);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-275.png` });
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('rail-to-win')).toBeVisible();

  // a bet of the list: the rail shows it, the list is gone, and Back brings both back
  await line.getByTestId('rail-record-bets').click();
  await lines.first().getByTestId('bets-popup-bet').click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator(`tr[data-key="bet:${past[6]!.id}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('rail-result')).toContainText('Lost');
  await page.goBack();
  await expect(lines).toHaveCount(7);
  await expect(page.getByTestId('rail-to-win')).toBeVisible();

  // the last square, with the list open
  const squares = line.getByTestId('rail-record-bet');
  await expect(squares).toHaveCount(5);
  await expect(squares.last()).toHaveAttribute('title', /^Jenkins 3 ass · 2\.00 · lost · 13\/10\/2026/);
  await squares.last().click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator(`tr[data-key="bet:${past[2]!.id}"]`)).toHaveAttribute('data-selected', 'true');
});
