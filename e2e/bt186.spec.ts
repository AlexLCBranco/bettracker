// BT-186: a dutch as a ladder's rung. Owner's case: a ladder waiting with H$ 3.495,04 whose first bet is a dutch.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test, viewMenu } from './helpers';

const H = { money: 'hypothetical' } as const;
const LADDER = { goalRungs: null, goalAmount: null, taken: false };

/** A ladder waiting with H$ 3.495,04: the extra win of a double dutch. */
async function waiting(page: Page, request: APIRequestContext, tag: string) {
  for (const n of [1, 2]) await createBet(request, { ...H, betText: `${tag} src ${n}`, stake: 1747.52, odds: 2, result: 'won', dutchId: `d-${tag}` });
  await page.goto('/ladders');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('ladder-ready').filter({ hasText: tag }).getByRole('button', { name: /Start ladder/ }).click();
  const line = page.getByTestId('ladder-waiting').filter({ hasText: tag });
  await expect(line).toContainText(/H\$\s3\.495,04/);
  return line;
}

/** Fills the tool and the dutch form that opens; `stake`: the total it must show. */
async function dutchIt(page: Page, tag: string, names: [string, string], stake: RegExp, submit: string) {
  await expect(page.getByTestId('rollover-mode')).toContainText(stake);
  await expect(page.getByLabel('Total stake')).toHaveValue(stake);
  await expect(page.getByLabel('Total stake')).not.toBeEditable();
  for (const [i, n] of names.entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} ${n}`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill(i ? '2.2' : '2');
  }
  await page.getByRole('button', { name: 'Log as ladder rung' }).click();
  const form = page.getByRole('dialog', { name: 'Log dutch' });
  await expect(form.getByTestId('dutch-rollover-note')).toContainText(/^Ladder rung: /);
  await expect(form.getByTestId('dutch-rollover-note')).toContainText(stake);
  await form.getByRole('button', { name: submit }).click();
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/ladders\?sel=/);
}

const cents = (bets: { stake: number }[]) => Math.round(bets.reduce((t, b) => t + b.stake, 0) * 100);

for (const both of [false, true])
  test(`first bet of a waiting ladder as a dutch, ${both ? 'both sides' : 'one side'} won: the payout is the next rung`, async ({ page, request, tag }) => {
    const line = await waiting(page, request, tag);
    // from its line, or from the New bet form
    if (both) {
      await line.getByRole('button', { name: 'Add first bet' }).click();
      await page.getByRole('dialog', { name: 'New bet' }).getByTestId('make-dutch').click();
    } else await line.getByTestId('first-dutch').click();
    await dutchIt(page, tag, ['jokic', 'murray'], /H\$\s3\.495,04/, 'Log 2 bets as the next rung');
    await expect(line).toHaveCount(0);

    await saved(page);
    const splits = (await betsTagged(request, tag)).filter((b) => b.ladder);
    expect(splits).toHaveLength(2);
    expect(cents(splits)).toBe(349504);
    expect(new Set(splits.map((b) => b.dutchId)).size).toBe(1);
    const row = page.locator(`[data-key="rollover:${splits[0]!.rolloverId}"]`);
    const rung = page.locator(`[data-testid="dutch-rung-row"][data-dutch-id="${splits[0]!.dutchId}"]`);
    await expect(row.getByTestId('type')).toHaveText('Ladder ×1');
    await expect(rung.getByTestId('chain-label')).toHaveText('Rung 1');
    await expect(rung.getByTestId('dutch-stake')).toContainText(/3\.495,04/);
    const split = (n: string) => page.locator(`[data-bet-id="${splits.find((b) => b.legs[0]!.selection.endsWith(n))!.id}"]`);
    await expect(split('jokic').getByTestId('chain-label')).toHaveText('Split 1');

    await split('murray').getByLabel(both ? 'Mark Won' : 'Mark Lost').click();
    await expect(row.getByTestId('result')).toHaveText(/^Alive /);
    await split('jokic').getByLabel('Mark Won').click();
    await saved(page);
    const now = (await betsTagged(request, tag)).filter((b) => b.ladder);
    const paid = Math.round(now.reduce((t, b) => t + (b.result === 'won' ? Math.round(b.stake * b.odds * 100) : 0), 0)) / 100;
    expect(paid > 7000).toBe(both);
    // no second ladder offered for the extra
    await expect(page.getByTestId('ladder-ready').filter({ hasText: tag })).toHaveCount(0);

    await row.getByTestId('next-rung').click();
    const next = page.getByRole('dialog', { name: 'Add ladder rung' });
    await expect(next.getByLabel('Stake')).toHaveValue(String(paid));
    if (!both) {
      await next.getByLabel('Odds', { exact: true }).fill('1.5');
      await next.getByLabel('Bet text').fill(`${tag} rung two`);
      await next.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(next).toBeHidden();
      await expect(row.getByTestId('type')).toHaveText('Ladder ×2');
      await expect(page.getByTestId('chain-label')).toHaveText(['Rung 1', 'Split 1', 'Split 2', 'Rung 2']);
      return;
    }
    // the next rung is a dutch too, and it loses: the ladder is lost
    await next.getByTestId('make-dutch').click();
    const text = new RegExp(paid.toLocaleString('pt-BR', { minimumFractionDigits: 2 }).replaceAll('.', '\\.'));
    await dutchIt(page, tag, ['doncic', 'reaves'], text, 'Log 2 bets as the next rung');
    await expect(row.getByTestId('type')).toHaveText('Ladder ×2');
    // folded, it is settled from the ladder's own row
    await row.getByRole('button', { name: 'Hide rungs' }).click();
    await expect(page.getByTestId('dutch-rung-row')).toHaveCount(0);
    await row.getByRole('button', { name: 'Dutch: none won' }).click();
    await expect(row.getByTestId('result')).toHaveText('Dead');
  });

test('the next rung from its button on the Bets page, and a dutch on the rung being played', async ({ page, request, tag }) => {
  const id = `lad-${tag}`;
  const bet = await createBet(request, { ...H, betText: `${tag} celtics`, stake: 100, odds: 2, result: 'won', rolloverId: id, ladder: LADDER, preAnalysis: 'kept' });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-key="rollover:${id}"]`);
  await row.getByTestId('dutch-rung').click();
  await expect(page.getByTestId('rollover-mode')).toContainText(/H\$\s200,00/);

  // the bet pending again: the new selections go on it, with its legs on each
  await request.patch(`/api/bets/${bet.id}`, { data: { result: 'pending' } });
  await page.goto('/ladders');
  await row.getByTestId('ladder-add-leg').click();
  await row.getByTestId('dutch-on-rung').click();
  await dutchIt(page, tag, ['jokic', 'murray'], /H\$\s100,00/, 'Log 2 bets on this rung');
  await saved(page);
  const splits = (await betsTagged(request, tag)).sort((a, b) => a.odds - b.odds);
  expect(splits.map((b) => [b.odds, b.legs.length, b.rolloverId])).toEqual([[4, 2, id], [4.4, 2, id]]);
  expect(cents(splits)).toBe(10000);
  expect(splits.find((b) => b.id === bet.id)!.preAnalysis).toBe('kept');
  await expect(row.getByTestId('type')).toHaveText('Ladder ×1');
  // one undo step
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('dutch-rung-row')).toHaveCount(0);
  await saved(page);
  const back = await betsTagged(request, tag);
  expect(back.map((b) => [b.id, b.stake, b.odds, b.dutchId])).toEqual([[bet.id, 100, 2, null]]);
});
