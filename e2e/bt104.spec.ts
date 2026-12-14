// BT-104: a bet can be marked "went to overtime": OT won it / lost it / already decided.
import { expect, saved, test, betsTagged, createBet } from './helpers';
import type { Locator, Page } from '@playwright/test';

const box = async (l: Locator) => (await l.boundingBox())!;
const otWon = async (page: Page) => {
  await page.goto('/analytics');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  const line = page.getByTestId('ot-line');
  await expect(line).toBeVisible();
  return (await line.getByTestId('ot-won').count()) ? Number(await line.getByTestId('ot-won').textContent()) : 0;
};

test('BT-104: mark a won bet "OT won it" in the T editor → green OT chip, columns stay, survives reload, export / import, Analytics counts it', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} lakers ml`, result: 'won', legs: [{ selection: `${tag} lakers ml`, odds: 2 }] });
  const wonBefore = await otWon(page);

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-testid=bet-row][data-bet-id="${b.id}"]`);
  const [profit0, result0] = await Promise.all([box(row.locator('[data-col="profit"]')), box(row.locator('[data-col="result"]'))]);

  await row.hover();
  await row.getByRole('button', { name: 'Label and actual result' }).click();
  await page.getByTestId('ot-button').click();
  // a won bet is offered "won it" and "already decided", never "lost it"
  const choices = page.getByTestId('ot-choices');
  await expect(choices.getByRole('button', { name: 'OT lost it' })).toHaveCount(0);
  await choices.getByRole('button', { name: 'OT won it' }).click();
  await page.getByTestId('annotator').getByRole('button', { name: 'Save' }).click();
  await saved(page);

  const chip = row.getByTestId('ot-chip');
  await expect(chip).toHaveText('OT');
  await expect(chip).toHaveAttribute('data-ot', 'won');
  await expect(chip).toHaveClass(/emerald/);
  await expect(chip).toHaveAttribute('title', /overtime is what won it/);
  const [profit1, result1] = await Promise.all([box(row.locator('[data-col="profit"]')), box(row.locator('[data-col="result"]'))]);
  expect([profit1.x, profit1.width, result1.x, result1.width]).toEqual([profit0.x, profit0.width, result0.x, result0.width]);
  expect((await betsTagged(request, tag))[0]!.overtime).toBe('won');

  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.locator(`[data-testid=bet-row][data-bet-id="${b.id}"]`).getByTestId('ot-chip')).toHaveAttribute('data-ot', 'won');

  // export → delete → import brings the mark back
  await page.getByRole('button', { name: 'Export and import' }).click();
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON' }).click()]);
  const { readFileSync } = await import('node:fs');
  const exported = JSON.parse(readFileSync(await json.path(), 'utf8')) as { bets: { id: string; overtime?: string }[] };
  const mine = exported.bets.filter((x) => x.id === b.id);
  expect(mine[0]!.overtime).toBe('won');
  await request.delete(`/api/bets/${b.id}`);
  await page.getByLabel('Import file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...exported, bets: mine })) });
  await expect(page.getByRole('status')).toHaveText('Imported 1 bet');
  expect((await betsTagged(request, tag))[0]!.overtime).toBe('won');

  expect(await otWon(page)).toBe(wonBefore + 1);
});

test('BT-104: the bet form sets the mark on a pending bet and on a combination leg', async ({ page, request, tag }) => {
  const b = await createBet(request, {
    betText: `${tag} a + b`,
    type: 'combination',
    odds: 4,
    legs: [
      { selection: `${tag} a`, odds: 2 },
      { selection: `${tag} b`, odds: 2 },
    ],
  });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-testid=bet-row][data-bet-id="${b.id}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit bet' });
  // pending: all three offered
  await dialog.getByRole('button', { name: 'Overtime', exact: true }).click();
  const group = dialog.getByRole('group', { name: 'Overtime', exact: true });
  await expect(group.getByRole('button')).toHaveText(['OT won it', 'OT lost it', 'OT, already decided', 'No OT']);
  await group.getByRole('button', { name: 'OT, already decided' }).click();
  await dialog.getByRole('button', { name: 'Overtime (leg 2)' }).click();
  await dialog.getByRole('group', { name: 'Overtime (leg 2)' }).getByRole('button', { name: 'OT lost it' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await saved(page);
  const stored = (await betsTagged(request, tag))[0]!;
  expect(stored.overtime).toBe('decided');
  expect(stored.legs.map((l) => l.overtime ?? null)).toEqual([null, 'lost']);
  await expect(row.getByTestId('ot-chip').first()).toHaveAttribute('data-ot', 'decided');
});
