// BT-146: skipped bets: on a ladder, from a planned pick, from the bet form; settled as "would have", counted nowhere.
import type { APIRequestContext, Page } from '@playwright/test';
import type { SkippedBet } from '../src/lib/skippedBets';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const skipped = async (request: APIRequestContext, tag: string) =>
  ((await (await request.get('/api/units')).json()) as { skippedBets: SkippedBet[] }).skippedBets.filter((s) => JSON.stringify(s).includes(tag));
const clean = async (request: APIRequestContext, tag: string) => {
  for (const s of await skipped(request, tag)) await request.delete('/api/skipped-bets', { data: { id: s.id } });
};
const skips = (page: Page, tag: string) => page.getByTestId('skipped-bet').filter({ hasText: tag });

test('a ladder: add one with a why, turn a planned pick into one, settle it, undo; the ladder is as it was', async ({ page, request, tag }) => {
  try {
    await createBet(request, { betText: `${tag} rung`, stake: 100, odds: 2, money: 'hypothetical', legs: [{ sport: 'NBA', selection: `${tag} rung`, odds: 2 }], rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: 1000, taken: false, planned: [{ id: 'p1', selection: `${tag} Later`, odds: 1.5, date: '' }] } });
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
    await page.goto('/ladders');
    const row = page.locator(`[data-rollover-id="${tag}-l"]`);
    const figures = async () => [await row.getByTestId('rollover-stake').innerText(), await row.getByTestId('rollover-odds').innerText(), await row.getByTestId('profit').innerText(), await page.getByTestId('ladder-report').innerText()];
    const before = await figures();

    await row.getByTestId('skip-add').click();
    const form = row.getByTestId('plan-form');
    await form.getByLabel('Skipped pick').fill(`${tag} Celtics ML`);
    await form.getByLabel('Skipped odds').fill('1.8');
    // no why, no skip
    await expect(form.getByRole('button', { name: 'Add skipped' })).toBeDisabled();
    await form.getByLabel('Why skipped').click();
    await page.getByRole('option', { name: 'Ladder too big for this bet' }).click();
    await form.getByLabel('No brainer').check();
    await form.getByRole('button', { name: 'Add skipped' }).click();
    await expect(skips(page, tag)).toHaveCount(1);
    await expect(skips(page, tag)).toContainText(/Skipped.*Celtics ML.*No brainer.*Why: Ladder too big for this bet/i);
    await expect(skips(page, tag).getByTestId('odds')).toHaveText('1.80');

    // a planned pick, skipped: one step, off the plan
    await row.getByRole('button', { name: `Skip ${tag} Later` }).click();
    await row.getByTestId('skip-ask').getByLabel('Why skipped').fill('Line moved');
    await row.getByRole('button', { name: 'Skip it' }).click();
    await expect(skips(page, tag)).toHaveCount(2);
    await expect(row.getByTestId('planned-pick')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(skips(page, tag)).toHaveCount(1);
    await expect(row.getByTestId('planned-pick')).toHaveCount(1);

    const one = skips(page, tag);
    await one.getByRole('button', { name: 'Would have won' }).click();
    await expect(one.getByTestId('skip-result')).toHaveText('Would have won');
    await one.getByRole('button', { name: 'Would have lost' }).click();
    await expect(one.getByTestId('skip-result')).toHaveText('Would have lost');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-ladder.png` });
    expect(await figures()).toEqual(before);
    await page.reload();
    await expect(one.getByTestId('skip-result')).toHaveText('Would have lost');
    expect(await skipped(request, tag)).toMatchObject([{ why: 'Ladder too big for this bet', result: 'lost', ladder: `${tag}-l` }]);
    expect(await betsTagged(request, tag)).toHaveLength(1);
  } finally {
    await saved(page);
    await clean(request, tag);
  }
});

test('the Bets page: from the form and a planned bet; on its day, in no figure; Analytics says how many would have won', async ({ page, request, tag }) => {
  try {
    await createBet(request, { betText: `${tag} placed`, gameDate: '2000-01-03', placedDate: '2000-01-03' });
    await page.goto('/');
    const table = page.getByTestId('bet-table');
    await expect(table).toContainText(`${tag} placed`);
    const headline = await page.getByTestId('stats').innerText();

    // the bet form
    await page.getByRole('button', { name: 'Full form' }).click();
    const dialog = page.getByRole('dialog', { name: 'New bet' });
    await dialog.getByLabel('Skipped', { exact: true }).check();
    await dialog.getByLabel('Stake').fill('40');
    await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
    await dialog.getByLabel('Bet text').fill(`${tag} from form`);
    await dialog.getByLabel('Game date').fill('03/01/2000');
    await dialog.getByLabel('Label', { exact: true }).fill('melted');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Say why you skipped it');
    await dialog.getByLabel('Why skipped').fill(`${tag} odds melted`);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const mine = skips(page, tag);
    await expect(mine).toHaveCount(1);
    await expect(mine).toContainText(/Skipped.*from form.*melted.*Why:.*odds melted/i);
    // on its own day, after the day's bets
    const order = await table.locator('tbody tr').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-date') ?? t.getAttribute('data-testid')));
    const day = order.indexOf('2000-01-03');
    expect(day).toBeGreaterThanOrEqual(0);
    expect(order.slice(day + 1).findIndex((x) => x === 'skipped-bet')).toBeGreaterThan(0);

    // changed in the same form
    await mine.getByRole('button', { name: `${tag} from form`, exact: true }).click();
    const edit = page.getByRole('dialog', { name: 'Edit skipped bet' });
    await expect(edit.getByLabel('Stake')).toHaveValue('40');
    await expect(edit.getByLabel('Why skipped')).toHaveValue(`${tag} odds melted`);
    await edit.getByLabel('Stake').fill('');
    await edit.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(edit).toHaveCount(0);
    await expect(mine.getByTestId('stake')).toHaveText('');

    // BT-166: the quick-add row has no "Skipped" box, its other three stay
    const row = page.locator('form').filter({ has: page.getByTestId('quick-add') });
    await expect(row.getByRole('checkbox')).toHaveCount(3);
    await expect(row.getByRole('checkbox', { name: 'Skipped' })).toHaveCount(0);
    for (const name of ['Bank if it wins', 'TV game', 'Special game']) await expect(row.getByText(name)).toBeVisible();
    // another one, from the full form
    await row.getByRole('button', { name: 'Full form' }).click();
    await dialog.getByLabel('Skipped', { exact: true }).check();
    await dialog.getByLabel('Why skipped').fill(`${tag} odds melted`);
    await dialog.getByLabel('Bet text').fill(`${tag} second`);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(mine).toHaveCount(2);

    // a planned bet
    await page.getByRole('tab', { name: /^Planned/ }).click();
    await page.getByRole('button', { name: '+ Plan a bet' }).click();
    await page.getByLabel('Planned pick').fill(`${tag} planned`);
    await page.getByLabel('Planned pick').press('Enter');
    await page.getByLabel('Planned pick').press('Escape');
    await page.getByRole('button', { name: `Skip ${tag} planned` }).click();
    await page.getByTestId('skip-ask').getByLabel('Why skipped').fill('Too late');
    await page.getByRole('button', { name: 'Skip it' }).click();
    await expect(page.getByTestId('planned-bet').filter({ hasText: tag })).toHaveCount(0);
    await expect(mine).toHaveCount(0);
    await page.getByRole('tab', { name: /^Open/ }).click();
    await expect(mine).toHaveCount(3);

    // settled: off Open, on Settled
    const second = mine.filter({ hasText: 'second' });
    await second.getByRole('button', { name: 'Would have won' }).click();
    await expect(mine).toHaveCount(2);
    await page.getByRole('tab', { name: 'Settled' }).click();
    await expect(second.getByTestId('skip-result')).toHaveText('Would have won');

    await page.getByRole('tab', { name: 'All' }).click();
    await expect(mine).toHaveCount(3);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bets.png` });
    expect(await page.getByTestId('stats').innerText()).toBe(headline);
    await saved(page);
    expect(await betsTagged(request, tag)).toHaveLength(1);

    await page.goto('/analytics');
    await expect(page.getByTestId('skipped-reason').filter({ hasText: `${tag} odds melted` })).toHaveText(new RegExp(`odds melted\\s*2\\s*1\\s*0`));
    if (process.env.SHOT) await page.getByTestId('skipped-box').screenshot({ path: `${process.env.SHOT}-box.png` });
  } finally {
    await saved(page);
    await clean(request, tag);
    for (const p of ((await (await request.get('/api/units')).json()) as { plannedBets: { id: string; selection: string }[] }).plannedBets.filter((x) => x.selection.includes(tag))) await request.delete('/api/planned-bets', { data: { id: p.id } });
  }
});
