// BT-308: the Stats tab of the Missions page: a system's line, a point on the graph that opens the mission's card, and the
// finished cards folded with their picks and results kept.
import { addPicks, betsTagged, expect, newMission, openFinishedMissions, saved, test } from './helpers';

test('BT-308: an Anchor settled and claimed is a line and a point in Stats, and its card keeps its picks', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '30', async () => undefined);
  await m.getByRole('button', { name: 'Build', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Build the bets' });
  await addPicks(box, [
    ['major-major', `${tag} barca ml`, '2'],
    ['major', `${tag} a ml`, '2'],
    ['major', `${tag} b ml`, '2'],
    ['major', `${tag} c ml`, '2'],
  ]);
  await box.getByRole('radio', { name: 'Anchor' }).check();
  await box.getByRole('button', { name: 'Log the bets' }).click();
  await expect(box).toBeHidden();
  await saved(page);

  // three bets of R$ 10 at 4.00; c loses: +30 +30 -10
  for (const b of await betsTagged(request, tag)) {
    const legs = b.legs.map((l) => ({ ...l, result: l.selection.includes(' c ml') ? 'lost' : 'won' }));
    const res = await request.patch(`/api/bets/${b.id}`, { data: { legs, result: legs.some((l) => l.result === 'lost') ? 'lost' : 'won' } });
    expect(res.ok(), await res.text()).toBe(true);
  }
  await page.reload();
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);
  // finished: folded away
  await expect(page.getByTestId('missions-finished-toggle')).toContainText('Finished');
  await expect(m).toHaveCount(0);

  await page.getByRole('tab', { name: 'Stats' }).click();
  // every mission of this test starts on 01/01/2000; the tables are read by this one's own book
  const line = page.getByTestId('mission-systems-row').and(page.locator('[data-row=anchor]'));
  await expect(line).toBeVisible();
  const book = page.getByTestId('mission-books-row').filter({ hasText: tag });
  await expect(book.locator('[data-col=claimed]')).toHaveText('1');
  await expect(book.locator('[data-col=bonus]')).toHaveText(/B\$\s25,00/);
  await expect(book.locator('[data-col=plus]')).toHaveText(/\+R\$\s50,00/); // BT-309: the bonus is not played yet: apart
  await expect(page.getByTestId('mission-lost-by-one-row').filter({ hasText: tag })).toContainText(`${tag} c ml killed 1`);
  await expect(page.getByTestId('mission-tiers').getByTestId('hit-row')).toContainText(['Major-major', 'Major']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-308.png`, fullPage: true });

  // a click on a heading orders by it, and the browser's back undoes it
  const bets = page.getByTestId('mission-systems').getByRole('columnheader', { name: 'Bets', exact: true });
  await bets.getByRole('button').click();
  await expect(bets).toHaveAttribute('aria-sort', 'descending');
  await page.goBack();
  await expect(bets).not.toHaveAttribute('aria-sort');

  // no mission in these dates; then back to all
  await page.getByLabel('Stats to').fill('01/01/1999');
  await expect(page.getByTestId('mission-stats')).toContainText('No mission started in these dates.');
  await expect(page.getByTestId('mission-total-plus')).toContainText('-');
  await page.getByLabel('Stats to').fill('');

  // the graph names the mission at each point; a click opens its card, unfolded
  const chart = page.getByTestId('mission-net-chart');
  await expect(page.getByTestId('mission-tier-chart').locator('.recharts-line-dots circle').first()).toBeVisible();
  const dots = chart.locator('.recharts-line-dots circle');
  await expect(dots.first()).toBeVisible();
  let hit = false;
  // the line is drawn in; other tests' missions can be on the graph too
  await expect(async () => {
    for (let i = 0; i < (await dots.count()) && !hit; i++) {
      await dots.nth(i).hover({ force: true });
      hit = await chart.locator('.recharts-tooltip-wrapper').filter({ hasText: `${tag} mission` }).isVisible();
      if (hit) await dots.nth(i).click({ force: true });
    }
    expect(hit).toBe(true);
  }).toPass({ timeout: 15_000 });
  await expect(m).toHaveAttribute('data-found', 'true');
  await expect(m).toBeInViewport();
  await expect(m.getByTestId('mission-state')).toHaveText('Claimed');
  await expect(m.getByTestId('mission-system-pick')).toHaveText([/Major-major · .*barca mlWon/, / a mlWon/, / b mlWon/, / c mlLost/]);
  await expect(m.getByTestId('mission-system-bet')).toHaveCount(3);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-308b.png` });

  // the click was one step
  await page.goBack();
  await expect(page.getByTestId('mission-stats')).toBeVisible();
  await page.getByRole('tab', { name: 'Missions', exact: true }).click();
  await openFinishedMissions(page);
  await expect(m).toBeVisible();
  await expect(m).not.toHaveAttribute('data-found');
});
