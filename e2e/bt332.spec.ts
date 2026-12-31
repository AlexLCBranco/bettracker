// BT-332: Analytics' search box finds a stat on any tab and lands on it; the Overview's chips jump to each breakdown.
import type { Locator, Page } from '@playwright/test';
import { SECTIONS } from '../src/lib/analyticsSections';
import { createBet, expect, test } from './helpers';

const find = (page: Page) => page.getByRole('combobox', { name: 'Find a stat' });
const options = (page: Page) => page.getByRole('listbox', { name: 'Stats found' }).getByRole('option');
/** In the window, and not under the top bar or the chips. */
const landed = async (page: Page, at: Locator) => {
  await expect(at).toBeInViewport();
  const chips = page.getByTestId('section-chips');
  const under = (await chips.count()) ? (await chips.boundingBox())! : { y: 0, height: 57 };
  await expect.poll(async () => (await at.boundingBox())!.y).toBeGreaterThanOrEqual(under.y + under.height);
};

test('BT-332: a stat is found on another tab, a chip scrolls to its breakdown, and both are steps of ← →', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  const leg = (selection: string, result = 'pending') => ({ sport: 'NBA', game: 'Magic @ Cavaliers', market: 'Points', selection, odds: 3, result });
  for (const [i, result] of ['won', 'lost', 'lost'].entries()) await createBet(request, { book: tag, betText: '', dutchId: `${tag}-d`, odds: 3, result, legs: [{ ...leg(`Franz ${30 + i} pts`), actual: '30 pts' }] });
  await createBet(request, { book: tag, betText: tag, type: 'combination', result: 'lost', legs: [leg('Franz 20 pts', 'won'), leg('Mobley 9 reb', 'lost')] });
  await page.goto('/analytics');

  // a chip, while the page is at its top and once it is not
  const chips = page.getByTestId('section-chips');
  await chips.getByRole('button', { name: 'TV game' }).click();
  const breakdown = page.getByTestId('breakdown');
  await expect(breakdown).toHaveClass(/found-flash/);
  await expect(page.getByRole('table', { name: 'By tv game' })).toBeVisible();
  await landed(page, breakdown);
  await expect(chips).toBeInViewport();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-332-chip.png` });
  await expect(breakdown).not.toHaveClass(/found-flash/);
  await chips.getByRole('button', { name: 'On the line' }).click();
  await landed(page, page.getByTestId('line-hits'));
  // none was skipped: no chip for it
  await expect(chips.getByRole('button', { name: 'Skipped' })).toHaveCount(0);

  // the search: its words, the tab each is on, Esc
  await find(page).fill('splits');
  await expect(options(page).filter({ hasText: 'By number of splits' })).toContainText('Dutches');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-332-find.png` });
  await find(page).press('Escape');
  await expect(find(page)).toHaveValue('');
  await expect(options(page)).toHaveCount(0);
  await find(page).fill('number splits');
  await find(page).press('Enter');
  await expect(page).toHaveURL(/tab=dutches/);
  const table = page.getByRole('table', { name: 'By number of splits' });
  await expect(table).toHaveClass(/found-flash/);
  await landed(page, table);
  await expect(find(page)).toHaveValue('');

  // one step back each: the Overview as it was, then the breakdown the first chip opened
  await page.getByTestId('page-back').click();
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await landed(page, page.getByTestId('line-hits'));
  await page.getByTestId('page-back').click();
  await landed(page, breakdown);
  await page.getByTestId('page-back').click();
  await expect(page.getByRole('table', { name: 'By sport' })).toHaveCount(1);
  await expect(page.getByTestId('page-back')).toBeDisabled();

  // every stat of the list that these bets draw is where the list says
  const none = ['Skipped bets', 'Angle bets', 'Leg record by back-to-back'];
  for (const s of SECTIONS.filter((x) => !none.includes(x.name))) {
    await find(page).fill(s.name);
    await options(page).filter({ hasText: s.name }).filter({ hasText: s.tab === 'dutches' ? 'Dutches' : '' }).first().click();
    await expect(page.locator(s.at), s.id).toHaveClass(/found-flash/);
    await expect(page.locator(s.at), s.id).toBeInViewport();
  }
  // and one with nothing in it says so
  await find(page).fill('Skipped bets');
  await find(page).press('Enter');
  await expect(page.getByText('Skipped bets: nothing to show yet')).toBeVisible();
});
