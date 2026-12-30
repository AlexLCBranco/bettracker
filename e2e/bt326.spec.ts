// BT-326: a game of the "Tonight" list says which meeting of the season it is, and shows his bets on the earlier ones.
import { createBet, expect, test } from './helpers';

const DAY = '2026-12-29';
const at = (id: string, date: string, away: string, home: string, score = '', tv = '') => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, tv, score];
const schedule = {
  teams: [],
  games: [
    at('01', '2026-11-20', 'LAC', 'IND', '110-118'), at('02', '2026-12-12', 'LAC', 'IND', '99-101'), at('05', DAY, 'IND', 'LAC', '', 'ESPN'), at('09', '2027-03-02', 'IND', 'LAC'),
    at('03', '2026-12-10', 'MIA', 'CHI', '90-91'), at('06', DAY, 'MIA', 'CHI'),
  ],
};

test('BT-326: the chip, its dot and the bets of the earlier meetings; a click opens one', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  // hypothetical, typed by tricodes: the money switch shows real money only
  const old = await createBet(request, { placedDate: '2026-12-12', gameDate: '2026-12-12', betText: `${tag} pacers ml`, money: 'hypothetical', result: 'won', legs: [{ sport: 'NBA', game: 'IND vs LAC', selection: `${tag} pacers ml`, odds: 2, result: 'won' }] });
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');

  const game = page.getByTestId('rail-game').filter({ has: page.locator('[data-team=IND]') });
  const chip = game.getByTestId('rail-meeting');
  await expect(chip).toHaveText('G3/4');
  await expect(chip).toHaveAttribute('aria-label', 'Meeting 3 of 4 this season, you bet an earlier one');
  await expect(chip.getByTestId('meeting-bet')).toBeVisible();
  const other = page.getByTestId('rail-game').filter({ has: page.locator('[data-team=MIA]') }).getByTestId('rail-meeting');
  await expect(other).toHaveText('G2/2');
  await expect(other.getByTestId('meeting-bet')).toHaveCount(0);
  // beside the TV mark, whole, in the time's own column; with wider letters too, as GitHub's Linux browser draws them
  await page.addStyleTag({ content: '[data-testid=rail-tv], [data-testid=rail-meeting] { letter-spacing: 0.3px !important }' });
  const [tv, c, column] = [(await game.getByTestId('rail-tv').boundingBox())!, (await chip.boundingBox())!, (await game.getByTestId('rail-time').evaluate((e) => e.parentElement!.getBoundingClientRect().right))];
  expect(Math.abs(tv.y - c.y)).toBeLessThanOrEqual(1);
  expect(c.x).toBeGreaterThanOrEqual(tv.x + tv.width);
  expect(c.x + c.width).toBeLessThanOrEqual(column);

  await chip.hover();
  const popup = page.getByRole('dialog', { name: 'Meetings this season' });
  await expect(popup.getByTestId('meeting')).toHaveText([/Sat 12 Dec.*LAC @ IND.*99–101.*pacers ml.*@ 2\.00.*Won/, /Fri 20 Nov.*LAC @ IND.*110–118$/]);
  await expect(popup.getByTestId('meeting-later')).toHaveText(/2 Mar.*IND @ LAC$/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-326.png` });
  // the pointer can go into it
  await popup.getByTestId('game-bet').hover();
  await page.waitForTimeout(500);
  await popup.getByTestId('game-bet').click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator(`tr[data-key="bet:${old.id}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('game-filter')).toHaveCount(0);
});
