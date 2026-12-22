// BT-164: planned picks have their own tab, with a count, and show on no other.
import { betsTagged, createBet, expect, saved, test } from './helpers';
import { clearPlans, plan } from './plans';

test('a planned pick shows on Planned only; the badge counts them; Place, Skip and × work there; the columns stay put', async ({ page, request, tag }) => {
  const today = new Date('2026-12-15T15:00:00-03:00');
  try {
    await page.clock.setFixedTime(today);
    await createBet(request, { betText: `${tag} open bet`, placedDate: '2026-12-15', gameDate: '2026-12-15' });
    await plan(request, `${tag} older`, '2026-12-15');
    await plan(request, `${tag} newer`, '2026-12-16');
    await page.goto('/');
    const rows = page.getByTestId('planned-bet').filter({ hasText: tag });
    const badge = page.getByTestId('planned-tab-count');
    const tab = (name: RegExp) => page.getByRole('tab', { name });
    await expect(page.getByRole('tablist', { name: 'Show' }).getByRole('tab')).toHaveText([/^Today/, /^All/, /^Open/, /^Planned/, /^Settled/, /^Banked/]);
    const before = Number(await badge.innerText());
    expect(before).toBeGreaterThanOrEqual(2);
    // on no other tab, the search neither
    await page.getByLabel('Search bets').fill(tag);
    const columns = () => page.getByTestId('bet-table').locator('th').evaluateAll((ths) => ths.map((t) => Math.round(t.getBoundingClientRect().left)));
    for (const name of [/^Today/, /^All/, /^Settled/, /^Banked/, /^Open/]) {
      await tab(name).click();
      await expect(tab(name)).toHaveAttribute('aria-selected', 'true');
      await expect(rows, String(name)).toHaveCount(0);
    }
    await expect(page.getByTestId('bet-table')).toContainText(`${tag} open bet`);
    const cols = await columns();

    await tab(/^Planned/).click();
    await expect(rows).toHaveText([/newer/, /older/]);
    await expect(page.getByTestId('bet-table')).not.toContainText('open bet');
    expect(await columns()).toEqual(cols);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-164.png` });
    // the search, and ← → through the tabs
    await page.getByLabel('Search bets').fill(`${tag} newer`);
    await expect(rows).toHaveCount(1);
    await page.getByLabel('Search bets').fill(`${tag} nothing`);
    await expect(page.getByText('No planned bets match this search.')).toBeVisible();
    await page.getByLabel('Search bets').fill('');
    await tab(/^Settled/).click();
    await page.getByTestId('page-back').click();
    await expect(tab(/^Planned/)).toHaveAttribute('aria-selected', 'true');
    await expect(rows).toHaveCount(2);

    // planned from another tab: it is not shown there, and says where it is
    await tab(/^All/).click();
    await page.getByRole('button', { name: '+ Plan a bet' }).click();
    await page.getByLabel('Planned pick').fill(`${tag} third`);
    await page.getByLabel('Planned pick').press('Enter');
    await expect(page.getByText('It waits on the Planned tab.')).toBeVisible();
    await page.getByLabel('Planned pick').press('Escape');
    await expect(rows).toHaveCount(0);
    await expect(badge).toHaveText(String(before + 1));

    await tab(/^Planned/).click();
    await expect(rows).toHaveCount(3);
    await page.getByRole('button', { name: `Remove planned ${tag} third` }).click();
    await expect(rows).toHaveCount(2);
    await page.getByRole('button', { name: `Skip ${tag} older` }).click();
    await page.getByTestId('skip-ask').getByLabel('Why skipped').fill('Too late');
    await page.getByRole('button', { name: 'Skip it' }).click();
    await expect(rows).toHaveCount(1);
    await expect(badge).toHaveText(String(before - 1));
    await rows.getByRole('button', { name: 'Place', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
    await dialog.getByLabel('Stake').fill('10');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rows).toHaveCount(0);
    await expect(badge).toHaveCount(before - 2 ? 1 : 0);
    await saved(page);
    expect(await betsTagged(request, tag)).toHaveLength(2);
  } finally {
    await saved(page);
    await clearPlans(request, tag);
  }
});
