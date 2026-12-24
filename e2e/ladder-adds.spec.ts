// BT-180: two waiting ladder amounts joined into one, put into a ladder that is running, and a typed amount added to it.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test, viewMenu } from './helpers';

const H = { money: 'hypothetical' } as const;
/** A double dutch whose extra win is H$ 1.747,52. */
const doubleWin = async (request: APIRequestContext, tag: string, name: string) => {
  for (const n of [1, 2]) await createBet(request, { ...H, betText: `${tag} ${name} ${n}`, stake: 873.76, odds: 2, result: 'won', dutchId: `d-${tag}-${name}` });
};
const waiting = (page: Page, tag: string) => page.getByTestId('ladder-waiting').filter({ hasText: tag });

test('the two lines of H$ 1.747,52 become one of H$ 3.495,04, go into a running ladder, and are never its profit', async ({ page, request, tag }) => {
  await doubleWin(request, tag, 'jenkins');
  await doubleWin(request, tag, 'butler');
  await createBet(request, { ...H, betText: `${tag} rung one`, stake: 100, odds: 2, rolloverId: `lad-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.goto('/ladders');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await page.keyboard.press('Escape');
  const ready = page.getByTestId('ladder-ready').filter({ hasText: tag });
  await expect(ready).toHaveCount(2);
  for (const left of [1, 0]) {
    await ready.first().getByRole('button', { name: /Start ladder/ }).click();
    await expect(ready).toHaveCount(left);
  }
  const lines = waiting(page, tag);
  await expect(lines).toHaveCount(2);
  for (const i of [0, 1]) await expect(lines.nth(i)).toContainText(/H\$\s1\.747,52/);

  // joined, undone, joined again
  const join = async () => {
    await lines.filter({ hasText: /jenkins/i }).getByRole('button', { name: 'Join…' }).click();
    const list = page.getByRole('group', { name: 'Join with:' });
    await expect(list.getByText('Join with:', { exact: true })).toBeVisible();
    const other = list.getByRole('button', { name: /butler/i }).filter({ hasText: tag });
    await expect(other).toHaveText(/→ makes H\$\s3\.495,04$/);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-189.png` });
    await other.click();
    await expect(lines).toHaveCount(1);
  };
  await join();
  await expect(lines).toContainText(/H\$\s3\.495,04 from .*jenkins.* and .*butler/i);
  await page.keyboard.press('Control+z');
  await expect(lines).toHaveCount(2);
  await join();
  await page.reload();
  await expect(lines).toContainText(/H\$\s3\.495,04/);

  // removed, each part is back where it came from
  await lines.getByRole('button', { name: 'Remove' }).click();
  await expect(lines).toHaveCount(0);
  await expect(ready).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(ready).toHaveCount(0);

  // into the ladder: its rung is being played, so it waits for the next one
  await lines.getByRole('button', { name: 'Add to a ladder…' }).click();
  await page.getByRole('group', { name: 'Add to:' }).getByRole('button', { name: new RegExp(`${tag} rung one`, 'i') }).click();
  await expect(lines).toHaveCount(0);
  const row = page.locator(`[data-rollover-id="lad-${tag}"]`);
  const added = page.getByTestId('ladder-added').filter({ hasText: tag });
  await expect(added).toContainText(/\+ H\$\s3\.495,04 from .* · goes on rung 2/);
  await expect(row.getByTestId('ladder-line')).toContainText(/H\$\s100,00 rides on rung 1, H\$\s3\.495,04 added for rung 2/);
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(row.getByTestId('take')).toHaveText(/Take H\$\s200,00/);
  await row.getByTestId('next-rung').click();
  const form = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(form.getByLabel('Stake')).toHaveValue('3695.04');
  await expect(form.getByTestId('rollover-note')).toContainText(/H\$\s200,00, and the H\$\s3\.495,04 added/);
  await form.getByLabel('Odds').fill('2');
  await form.getByLabel('Bet text').fill(`${tag} rung two`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  // on the rung now: a line for each part, nothing left to take out
  await expect(added).toHaveCount(2);
  await expect(added.getByRole('button', { name: 'Remove' })).toHaveCount(0);

  // a typed amount
  await row.getByTestId('money-add').click();
  await row.getByLabel('Money to add').fill('51.37');
  await row.getByRole('button', { name: 'Add money', exact: true }).click();
  const typed = page.getByTestId('ladder-added').filter({ hasText: /51,37 from a typed amount · goes on rung 3/ });
  await expect(typed).toHaveCount(1);
  // lost: only his own 100 is gone, the wins were the dutches'; what never went on is a line of its own again
  await row.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(row.getByTestId('rollover-stake')).toContainText(/3\.595,04/);
  await expect(row.getByTestId('profit')).toContainText(/-H\$\s100,00/);
  await expect(typed).toHaveCount(0);
  const own = page.getByTestId('ladder-waiting').filter({ hasText: /51,37/ });
  await own.getByRole('button', { name: 'Remove' }).click();
  await expect(own).toHaveCount(0);
  await saved(page);
  const second = (await betsTagged(request, tag)).find((b) => b.betText.includes('rung two'))!;
  expect(second.stake).toBe(3695.04);
  expect(second.ladder!.added!.map((a) => a.amount)).toEqual([1747.52, 1747.52]);
});
