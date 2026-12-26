// BT-94: Part of game: chips in the bet form, "@2h" endings in quick add and the form, the tag on the muted line, the
// Analytics "By part of game" table, and "Fix old bets" one by one and all at once, with undo.
import { betsTagged, createBet, expect, saved, test, viewMenu } from './helpers';
import type { Page } from '@playwright/test';

const PARTS = ['1H', '2H', '1Q', '2Q', '3Q', '4Q', 'OT', 'More'] as const;

async function search(page: Page, tag: string) {
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
}

test('BT-94: each chip saves its part and the tag shows; More keeps its time left; Full game has no tag', async ({ page, request, tag }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  for (const p of [...PARTS, 'Full game'] as const) {
    await page.getByRole('button', { name: 'Full form' }).click();
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await dialog.getByLabel('Stake').fill('10');
    await dialog.getByLabel('Odds', { exact: true }).fill('2');
    await dialog.getByLabel('Bet text').fill(`${tag} ${p}`);
    const chips = dialog.getByRole('group', { name: 'Part of game', exact: true });
    await chips.getByRole('button', { name: p, exact: true }).click();
    await expect(chips.getByRole('button', { name: p, exact: true })).toHaveAttribute('aria-pressed', 'true');
    if (p === 'More') await dialog.getByLabel('Part of game: time left').fill('5 min left in 3q');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await saved(page);
  const bets = await betsTagged(request, tag);
  const byText = new Map(bets.map((b) => [b.betText.replace(`${tag} `, ''), b]));
  expect([...PARTS, 'Full game'].map((p) => byText.get(p)?.part)).toEqual(['1h', '2h', '1q', '2q', '3q', '4q', 'ot', 'more', 'full']);
  expect(byText.get('More')!.timeLeft).toBe('5 min left in 3Q');

  await search(page, tag);
  for (const p of PARTS) {
    const row = page.getByTestId('bet-row').filter({ hasText: `${tag} ${p}` }).filter({ has: page.getByTestId('part-tag') });
    await expect(row.getByTestId('part-tag')).toHaveText(p === 'More' ? 'More · 5 min left in 3Q' : p);
    // never inside the bet text
    await expect(row.getByTestId('bet-text')).not.toContainText(p === 'More' ? '5 min' : `${p} ${p}`);
  }
  await expect(page.getByTestId('bet-row').filter({ hasText: `${tag} Full game` }).getByTestId('part-tag')).toHaveCount(0);
});

test('BT-94: "@2h" in quick add and "@4q" / "@more …" in the form are cut from the text and set the part', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByTestId('quick-add').fill(`100 @2.10 ${tag} Shai 12 pts @2h`);
  await page.getByTestId('quick-add').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).length).toBe(1);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ betText: `${tag} Shai 12 pts`, part: '2h', stake: 100 });

  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
  await dialog.getByLabel('Bet text').fill(`${tag} Jokic 5 more pts @more 5 min left in 3q`);
  await dialog.getByLabel('Bet text').blur();
  await expect(dialog.getByLabel('Bet text')).toHaveValue(`${tag} Jokic 5 more pts`);
  const chips = dialog.getByRole('group', { name: 'Part of game', exact: true });
  await expect(chips.getByRole('button', { name: 'More', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByLabel('Part of game: time left')).toHaveValue('5 min left in 3Q');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).length).toBe(2);
  expect((await betsTagged(request, tag)).find((b) => b.betText.includes('Jokic'))).toMatchObject({ part: 'more', timeLeft: '5 min left in 3Q' });

  await search(page, tag);
  await expect(page.getByTestId('bet-row').filter({ hasText: 'Shai' }).getByTestId('part-tag')).toHaveText('2H');
});

test('BT-94: Analytics "By part of game" has the row with the right numbers', async ({ page, request, tag }) => {
  // OT: won 10 @2 (+10), lost 10 @2 (-10), won 10 @3 (+20) → 3 bets, 2W/1L, R$ 30 wagered, +20, ROI +66.7%, needs 44.4%
  for (const [result, odds] of [['won', 2], ['lost', 2], ['won', 3]] as const) await createBet(request, { betText: `${tag} ot`, stake: 10, odds, result, part: 'ot' });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  const table = page.getByRole('table', { name: 'By part of game' });
  await expect(table).toBeVisible();
  const ot = table.getByTestId('analytics-row').filter({ has: page.getByRole('button', { name: 'Show the bets: OT', exact: true }) });
  await expect(ot.getByTestId('cell-bets')).toContainText('3');
  await expect(ot.getByTestId('cell-wagered')).toContainText('30');
  await expect(ot.getByTestId('cell-profit')).toContainText('20');
  await expect(ot.getByTestId('cell-roi')).toHaveText('+66.7%');
  await expect(ot.getByTestId('cell-winrate')).toContainText('2W/1L');
  await expect(ot.getByTestId('cell-needs')).toHaveText('44.4%');
});

test('BT-94: Fix old bets, one by one and all at once; one undo brings each change back', async ({ page, request, tag }) => {
  test.setTimeout(60_000);
  await createBet(request, { betText: `${tag} Shai 12 pts 2h` });
  await createBet(request, { betText: `${tag} Jokic 6 4Q pts` });
  await createBet(request, { betText: `${tag} Jokic 5 more pts (5 min left in 3q)` });
  await createBet(request, { betText: `${tag} Lakers h2h` });
  const part = async (word: string) => (await betsTagged(request, tag)).find((b) => b.betText.includes(word))!;

  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  const box = page.getByTestId('fix-old-bets');
  await box.getByRole('button', { name: /^Fix old bets/ }).click();
  // on the live site the list may hold the owner's own bets: skip every one that is not this test's
  for (;;) {
    const other = box.getByTestId('fix-row').filter({ hasNotText: tag }).first();
    if (!(await other.count())) break;
    await other.getByRole('button', { name: /^Skip/ }).click();
  }
  const rows = box.getByTestId('fix-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Shai' }).getByTestId('part-tag')).toHaveText('2H');
  await expect(rows.filter({ hasText: '6 4Q' }).getByTestId('part-tag')).toHaveText('4Q');
  await expect(rows.filter({ hasText: 'more pts' }).getByTestId('part-tag')).toHaveText('More · 5 min left in 3Q');
  // nothing changed yet
  expect((await part('Shai')).part).toBe('full');

  // one by one, then undo it
  await rows.filter({ hasText: 'Shai' }).getByRole('button', { name: /^Set/ }).click();
  await expect.poll(async () => (await part('Shai')).part).toBe('2h');
  await expect(rows).toHaveCount(2);
  expect((await part('Shai')).betText).toBe(`${tag} Shai 12 pts 2h`);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await part('Shai')).part).toBe('full');
  await expect(rows).toHaveCount(3);

  // all at once, then one undo takes all of them back
  await box.getByRole('button', { name: 'Set all 3' }).click();
  await expect.poll(async () => [(await part('Shai')).part, (await part('6 4Q')).part, (await part('more pts')).part, (await part('more pts')).timeLeft]).toEqual(['2h', '4q', 'more', '5 min left in 3Q']);
  await expect(box).toBeHidden();
  expect((await part('h2h')).part).toBe('full');
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => [(await part('Shai')).part, (await part('6 4Q')).part, (await part('more pts')).part]).toEqual(['full', 'full', 'full']);
});
