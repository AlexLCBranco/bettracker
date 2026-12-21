// A banked shot worth far more than one is split in half from the Banked list, undone, split again and joined back.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('split a banked shot in the list, undo it, then join it back from its row', async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  await createBet(request, { betText: `${tag} big`, stake: 2000, odds: 1.7, unitSize: 1000, result: 'won', rolloverId: r, banked: true });
  await createBet(request, { betText: `${tag} small`, stake: 1000, odds: 1.77, unitSize: 1000, result: 'won', rolloverId: `${r}-s`, banked: true });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const rows = page.getByTestId('rollover-row');
  await expect(rows).toHaveCount(2);

  await page.getByTestId('banked').click();
  const panel = page.getByTestId('banked-panel');
  const items = panel.getByTestId('banked-item');
  // only the one that started from 2u
  await expect(panel.getByTestId('banked-split')).toHaveCount(1);
  // its buttons and texts never sit on each other
  const box = async (l: ReturnType<typeof panel.getByTestId>) => (await l.boundingBox())!;
  const big = panel.locator('li').filter({ hasText: '3.400,00' });
  await big.getByTestId('banked-item').hover();
  await expect(big.getByTestId('banked-actions')).toHaveCSS('opacity', '1');
  await expect(big.getByTestId('banked-since')).toBeHidden();
  const needs = await box(big.getByText(/^needs/));
  const split = await box(big.getByTestId('banked-split'));
  const whatIf = await box(big.getByTestId('banked-whatif-toggle'));
  expect(needs.x + needs.width).toBeLessThanOrEqual(split.x);
  expect(split.x + split.width).toBeLessThanOrEqual(whatIf.x + 1);
  await panel.screenshot({ path: test.info().outputPath('before.png') });

  await panel.getByTestId('banked-split').click();
  await expect(items).toHaveCount(3);
  await expect(items.filter({ hasText: '1.700,00' })).toHaveCount(2);
  await expect(items.filter({ hasText: '1.700,00' }).first()).toContainText('needs 1.06+');
  await expect(items.getByTestId('part-chip')).toHaveText(['1/2', '2/2']);
  await panel.screenshot({ path: test.info().outputPath('after.png') });
  await page.keyboard.press('Escape');

  // the log: one row for the two halves (BT-149), with what the shot was
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('halves-chip')).toHaveText('2 halves');
  await expect(rows.getByTestId('part-chip')).toHaveCount(0);
  await expect(page.getByTestId('split-line')).toHaveCount(0);
  expect(await page.getByTestId('bet-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('log.png') });

  await saved(page);
  await page.keyboard.press('Control+z');
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('halves-chip')).toHaveCount(0);

  const row = page.locator(`[data-key="rollover:${r}"]`);
  const menu = async (name: string) => {
    await row.hover();
    await row.getByRole('button', { name: 'More rollover actions' }).click();
    await page.getByRole('menuitem', { name }).click();
  };
  await menu('Split in half');
  await expect(page.getByTestId('halves-chip')).toHaveCount(1);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('halves-chip')).toHaveCount(1);
  await menu('Join back');
  await expect(page.getByTestId('halves-chip')).toHaveCount(0);
  await expect(rows).toHaveCount(2);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.stake).sort()).toEqual([1000, 2000]);
});
