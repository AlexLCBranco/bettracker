// BT-142: planned bets on the Bets page: written down with no odds, counted nowhere, placed through the bet form.
import type { APIRequestContext } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const planned = async (request: APIRequestContext, tag: string) => ((await (await request.get('/api/units')).json()) as { plannedBets: { id: string; selection: string; odds: number | null; date: string }[] }).plannedBets.filter((p) => p.selection.includes(tag));

test('plan a bet with no odds, change it, place it, undo; nothing counts it', async ({ page, request, tag }) => {
  try {
    await createBet(request, { betText: `${tag} open bet`, book: `${tag}` });
    await page.goto('/?tab=open');
    const rows = page.getByTestId('planned-bet').filter({ hasText: tag });
    const headline = page.getByTestId('stats');
    await expect(page.getByTestId('bet-table')).toContainText(`${tag} open bet`);
    const before = await headline.innerText();
    const due = await page.getByTestId('due-count').innerText();

    await page.getByRole('button', { name: '+ Plan a bet' }).click();
    const form = page.getByTestId('plan-form');
    const pick = form.getByLabel('Planned pick');
    await expect(pick).toBeFocused();
    await expect(form.getByLabel('Planned game day')).not.toHaveValue('');
    await pick.fill(`${tag} Lakers ML`);
    await pick.press('Enter');
    await expect(rows).toHaveCount(1);
    // ready for the next one
    await expect(pick).toHaveValue('');
    await expect(pick).toBeFocused();
    await pick.fill(`${tag} Old pick`);
    await form.getByLabel('Planned odds').fill('1.85');
    await form.getByLabel('Planned game day').fill('03/01/2000');
    await form.getByRole('button', { name: 'Plan it' }).click();
    await expect(rows).toHaveCount(2);
    await pick.press('Escape');
    await expect(form).toHaveCount(0);

    // its day has passed: first, and amber
    await expect(rows.nth(0)).toContainText(/Planned.*Old pick.*3 Jan 2000.*@ 1\.85/i);
    await expect(rows.nth(0).getByTestId('planned-day')).toHaveClass(/amber/);
    await expect(rows.nth(1)).toContainText(/Lakers ML.*today.*no odds yet/i);
    await expect(rows.nth(1).getByTestId('planned-day')).not.toHaveClass(/amber/);
    expect(await headline.innerText()).toBe(before);
    expect(await page.getByTestId('due-count').innerText()).toBe(due);
    await saved(page);
    expect(await betsTagged(request, tag)).toHaveLength(1);
    // the same columns as the bets: the odds end where theirs do, nothing runs over the pick
    const right = async (l: ReturnType<typeof page.locator>) => l.evaluate((e) => Math.round(e.getBoundingClientRect().right));
    const head = page.getByTestId('bet-table').locator('th', { hasText: 'Odds' });
    for (const i of [0, 1]) expect(await right(rows.nth(i).locator('td').nth(3).locator('span'))).toBeLessThanOrEqual(await right(head));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

    // on Today after a reload, not on All
    await page.reload();
    await expect(rows).toHaveCount(2);
    await page.getByRole('tab', { name: /^Today/ }).click();
    await expect(rows).toHaveCount(2);
    await page.getByRole('tab', { name: 'All' }).click();
    await expect(rows).toHaveCount(0);
    await page.getByRole('tab', { name: /^Open/ }).click();

    // ✕ is one undo step
    await rows.nth(0).getByRole('button', { name: /Remove planned/ }).click();
    await expect(rows).toHaveCount(1);
    await page.keyboard.press('Control+z');
    await expect(rows).toHaveCount(2);
    // a click on the pick changes it
    await rows.nth(0).getByRole('button', { name: `${tag} Old pick`, exact: true }).click();
    await form.getByLabel('Planned pick').fill(`${tag} New pick`);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(rows.nth(0)).toContainText('New pick');

    // Place: closed without saving, it stays
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await rows.nth(1).getByRole('button', { name: 'Place', exact: true }).click();
    await expect(dialog.getByLabel('Odds', { exact: true })).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(rows).toHaveCount(2);
    await rows.nth(1).getByRole('button', { name: 'Place', exact: true }).click();
    await dialog.getByLabel('Stake').fill('10');
    await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rows).toHaveCount(1);
    await saved(page);
    expect((await betsTagged(request, tag)).find((b) => b.betText.includes('Lakers'))).toMatchObject({ stake: 10, odds: 1.9, result: 'pending', type: 'solo' });
    expect((await planned(request, tag)).map((p) => p.selection)).toEqual([`${tag} New pick`]);

    // one undo: the bet is gone and the plan is back
    await page.keyboard.press('Control+z');
    await expect(rows).toHaveCount(2);
    await saved(page);
    expect(await betsTagged(request, tag)).toHaveLength(1);
    expect(await planned(request, tag)).toHaveLength(2);
  } finally {
    for (const p of await planned(request, tag)) await request.delete('/api/planned-bets', { data: { id: p.id } });
  }
});
