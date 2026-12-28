// BT-286: under a dutch's odds, in small, what it is at if both splits win.
import { createBet, expect, test } from './helpers';

const day = { placedDate: '2000-01-02', gameDate: '2000-01-02' };

test('BT-286: "1.47", then "both 2.94" under it; a rung and the panel say it too', async ({ page, request, tag }, info) => {
  await page.setViewportSize({ width: 1900, height: 900 });
  const mk = (dutchId: string, name: string, stake: number, odds: number, more = {}) => createBet(request, { ...day, dutchId, stake, odds, betText: '', legs: [{ selection: `${tag} ${name}`, odds }], ...more });
  const two = `two-${tag}`;
  const first = await mk(two, 'Acuff 2 4q ass', 579.47, 2.54);
  await mk(two, '9 4q pts', 420.53, 3.5);
  const three = `three-${tag}`;
  for (const [i, odds] of [12, 13, 14].entries()) await mk(three, `long ${i}`, 10, odds);
  const ladder = { rolloverId: `la-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  const rung = `rung-${tag}`;
  for (const odds of [2.5, 3.5]) await mk(rung, `rung at ${odds}`, 100, odds, ladder);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const row = page.locator(`[data-dutch-id="${two}"]`);
  await expect(row.getByTestId('dutch-odds')).toHaveText('1.47');
  await expect(row.getByTestId('dutch-odds-all')).toHaveText('both 2.94');
  await expect(page.locator(`[data-dutch-id="${three}"]`).getByTestId('dutch-odds-all')).toHaveText('all 3 13.00');
  await expect(page.locator(`[data-dutch-id="${rung}"]`).getByTestId('dutch-odds-all')).toHaveText('both 3.00');

  // under the odds, one line, in the column; the row is no taller for it
  for (const id of [two, three]) {
    const m = await page.locator(`[data-dutch-id="${id}"]`).evaluate((tr) => {
      const all = tr.querySelector<HTMLElement>('[data-testid=dutch-odds-all]')!;
      const td = all.closest('td')!;
      const [a, n, c] = [all, tr.querySelector('[data-testid=dutch-odds]')!, td].map((e) => e.getBoundingClientRect());
      const text = document.createRange();
      text.selectNodeContents(all);
      const tall = tr.getBoundingClientRect().height;
      all.style.display = 'none';
      const without = tr.getBoundingClientRect().height;
      all.style.display = '';
      return { under: a!.top >= n!.bottom - 3, line: a!.height, left: text.getBoundingClientRect().left - c!.left, over: td.scrollWidth - td.clientWidth, grew: tall - without };
    });
    expect(m.under).toBe(true);
    expect(m.line).toBe(16);
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.over).toBeLessThanOrEqual(0);
    expect(m.grew).toBe(0);
  }

  await row.locator('[data-col=profit]').click();
  const panel = page.getByTestId('rail-bet-stake');
  await expect(panel).toContainText('@ 1.47');
  await expect(panel.getByTestId('dutch-odds-all')).toHaveText('both 2.94');
  await page.screenshot({ path: info.outputPath('bt286.png') });

  // no "Both win" line any more: no second number either
  await request.patch(`/api/bets/${first.id}`, { data: { result: 'won', legs: [{ selection: `${tag} Acuff 2 4q ass`, odds: 2.54, result: 'won' }] } });
  await page.reload();
  await expect(row.getByTestId('dutch-odds')).toHaveText('1.47');
  await expect(row.getByTestId('dutch-odds-all')).toHaveCount(0);
});
