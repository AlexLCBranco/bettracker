// BT-254: a bet on a later part of the game (More, 2Q to 4Q, 2H, OT) is always Live; "Fix old bets" lists the ones saved before.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const WHY = 'A bet on this part of the game is placed during the game';

test('BT-254: 4Q in the form turns Pregame off and the row says LIVE; a leg row does it too; 1H stays free', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} fourth`);
  const box = form.getByLabel('Situation', { exact: true });
  await box.selectOption('pregame');
  const part = (name: string) => form.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name, exact: true }).click();
  await part('1H');
  await expect(box).toHaveValue('pregame');
  await part('4Q');
  await expect(box).toHaveValue('live');
  await expect(box).toHaveAttribute('title', WHY);
  await expect(box.locator('option[value=pregame]')).toBeDisabled();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.getByTestId('bet-row').filter({ hasText: 'fourth' });
  await expect(row.getByTestId('live-tag')).toHaveText('LIVE');
  await expect(row.getByTestId('live-tag')).toHaveAttribute('title', WHY);
  await row.getByTestId('live-tag').click({ force: true });
  await expect(row.getByTestId('live-tag')).toHaveText('LIVE');
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ part: '4q', situation: 'live' });

  // one leg of a combination is enough
  await page.getByRole('button', { name: 'Full form' }).click();
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await box.selectOption('pregame');
  await form.getByRole('group', { name: 'Leg 2 part of game' }).getByRole('button', { name: 'More', exact: true }).click();
  await expect(box).toHaveValue('live');
  await form.getByRole('group', { name: 'Leg 2 part of game' }).getByRole('button', { name: 'Full game', exact: true }).click();
  await expect(box).toHaveValue('pregame');
});

test('BT-254: the dutch form and quick add follow the same rule', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const [i, odds] of ['2.96', '3.30'].entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} pick ${i + 1}`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill(odds);
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  const box = dialog.getByLabel('Situation', { exact: true });
  await box.selectOption('pregame');
  await dialog.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: '3Q', exact: true }).click();
  await expect(box).toHaveValue('live');
  await expect(box.locator('option[value=pregame]')).toBeDisabled();
  await page.keyboard.press('Escape');

  await page.goto('/');
  await page.getByTestId('quick-add').fill(`10 @2 ${tag} Shai 5 pts @more 3 min left in 3q`);
  await page.getByTestId('quick-add').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.part, b.situation])).toEqual([['more', 'live']]);
});

test('BT-254: "Fix old bets" makes the old ones live with one button; one undo puts them back', async ({ page, request, tag }) => {
  // its button changes every bet listed
  test.skip(!!process.env.E2E_BASE_URL, 'never on the live site: it would change real bets');
  const old = [];
  for (const part of ['2h', 'more']) {
    const b = await createBet(request, { betText: `${tag} old ${part}`, part });
    expect(b.situation).toBe('live');
    // as it was saved before the rule
    expect((await request.patch(`/api/bets/${b.id}`, { data: { situation: 'pregame' } })).ok()).toBe(true);
    old.push(b);
  }
  const now = async () => (await betsTagged(request, tag)).map((b) => b.situation);
  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  const box = page.getByTestId('fix-pregame');
  await box.getByRole('button', { name: /^Fix old bets: Pregame/ }).click();
  await expect(box.getByTestId('fix-pregame-row').filter({ hasText: tag })).toHaveCount(2);
  expect(await now()).toEqual(['pregame', 'pregame']);
  await box.getByRole('button', { name: 'Make these Live' }).click();
  await expect(box).toHaveCount(0);
  await saved(page);
  expect(await now()).toEqual(['live', 'live']);
  await page.keyboard.press('Control+z');
  await expect(box.getByTestId('fix-pregame-row').filter({ hasText: tag })).toHaveCount(2);
  await saved(page);
  expect(await now()).toEqual(['pregame', 'pregame']);
});
