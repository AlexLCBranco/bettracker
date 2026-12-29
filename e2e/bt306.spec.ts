// BT-306: "Build" on a mission's card makes its combinations out of his picks, with the stakes worked out, and logs them.
import type { Locator } from '@playwright/test';
import { betsTagged, expect, newMission, saved, test } from './helpers';

const addPicks = async (box: Locator, picks: [tier: string, selection: string, odds: string][]) => {
  for (const [i, [tier, selection, odds]] of picks.entries()) {
    if (i >= (await box.getByTestId('builder-pick').count())) await box.getByRole('button', { name: 'Add pick' }).click();
    const n = `Pick ${i + 1}`;
    if (tier) await box.getByLabel(`${n} tier`).selectOption(tier);
    await box.getByLabel(`${n} selection`).fill(selection);
    await box.getByLabel(`${n} odds`).fill(odds);
  }
};

test('BT-306: an Anchor of 2 + 4 on a R$ 50 mission is logged as 8 bets, and Ctrl+Z takes them all away', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '50', async (form) => {
    await form.getByLabel('Minimum total odds').fill('3');
  });
  await m.getByRole('button', { name: 'Build', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Build the bets' });
  const log = box.getByRole('button', { name: 'Log the bets' });
  await addPicks(box, [
    ['major-major', `${tag} barca ml`, '2'],
    ['major-major', `${tag} real ml`, '2.1'],
    ['major', `${tag} a ml`, '1.7'],
    ['major', `${tag} b ml`, '1.6'],
    ['major', `${tag} c ml`, '2'],
    ['major', `${tag} d ml`, '1.45'],
  ]);

  // the picks are there after the window, and the page, were closed
  await box.getByRole('button', { name: 'Close' }).click();
  await saved(page);
  await page.reload();
  await m.getByRole('button', { name: 'Build', exact: true }).click();
  await expect(box.getByLabel('Pick 6 selection')).toHaveValue(`${tag} d ml`);
  await expect(box.getByLabel('Pick 2 tier')).toHaveValue('major-major');

  await box.locator('[data-system=anchor]').click();
  await expect(box.getByTestId('builder-bet')).toHaveCount(8);
  await expect(box.getByTestId('builder-total')).toHaveText(/R\$\s50,00/);
  // 2 × 1.45 is under the mission's odds: nothing is logged until the book's price is typed
  await expect(box.getByTestId('builder-refused')).toContainText('1 of 8 under odds 3.00');
  await expect(log).toBeDisabled();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-306.png` });
  const price = box.getByLabel(`Odds of ${tag} barca ml + ${tag} d ml`);
  await price.fill('3.05');
  await price.blur();
  await expect(box.getByTestId('builder-refused')).toHaveCount(0);
  await log.click();
  await expect(box).toBeHidden();
  await saved(page);

  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s50,00 of R\$\s50,00/);
  await expect(m.getByTestId('mission-system')).toContainText('Anchor · 8 bets');
  await m.getByTestId('mission-system').getByRole('button').click();
  await expect(m.getByTestId('mission-system-bet')).toHaveCount(8);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-306b.png` });
  const bets = await betsTagged(request, tag);
  expect(bets).toHaveLength(8);
  expect(Math.round(bets.reduce((s, b) => s + b.stake * 100, 0))).toBe(5000);
  for (const b of bets) expect(b).toMatchObject({ type: 'combination', result: 'pending', money: 'real', book: tag, source: { kind: 'mission', system: 'anchor' } });
  expect(bets.find((b) => b.betText === `${tag} barca ml + ${tag} d ml`)!.odds).toBe(3.05);

  await page.keyboard.press('Control+z');
  await expect(m.getByTestId('mission-system')).toHaveCount(0);
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(0);
  const kept = ((await (await request.get('/api/missions')).json()) as { book: string; build: { draft: { picks: unknown[] }; logged: unknown[] } }[]).find((x) => x.book === tag)!;
  expect(kept.build.logged).toEqual([]);
  expect(kept.build.draft.picks).toHaveLength(6);
});

test('BT-306: Build is only on a mission that asks for an amount staked', async ({ page, tag }) => {
  const m = await newMission(page, tag, '2', async (form) => {
    await form.getByLabel('Target type').selectOption('won');
  });
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await expect(m.getByRole('button', { name: 'Build', exact: true })).toHaveCount(0);
});
