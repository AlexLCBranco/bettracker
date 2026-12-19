// A ladder like a parlay built over time: three logged bets become one, legs are added while it plays, one miss ends it.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('three logged bets become a ladder; a leg and a logged bet join it; each settles on its own; undo gives the bets back', async ({ page, request, tag }) => {
  const make = (text: string, odds: number) => createBet(request, { betText: `${tag} ${text}`, odds, stake: 100, money: 'hypothetical', legs: [{ selection: `${tag} ${text}`, odds }] });
  await make('Blazers ML', 1.58);
  await make('Flagg 8 ass', 1.72);
  await make('Jokic 8 ass', 1.64);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  const bets = page.getByTestId('bet-row');
  await expect(bets).toHaveCount(3);
  const tick = async (i: number) => bets.nth(i).locator('td').first().click({ modifiers: ['Control'] });
  for (const i of [0, 1, 2]) await tick(i);
  const bar = page.getByTestId('bulk-bar');
  await bar.getByRole('button', { name: 'Ladder…' }).click();
  await bar.getByLabel('Ladder stake').fill('50');
  await expect(bar.getByTestId('bulk-ladder')).toContainText(/3 legs @ 4\.46 · H\$\s50,00 pays H\$\s223,00/);
  await bar.getByLabel('Keep the bets too').uncheck();
  await bar.getByRole('button', { name: 'Start ladder' }).click();

  const row = page.getByTestId('rollover-row').filter({ hasText: tag });
  await expect(row.getByTestId('ladder-legs')).toHaveText('3 legs');
  await expect(row.getByTestId('rollover-odds')).toHaveText('4.46');
  await expect(row.getByTestId('rollover-stake')).toContainText('50,00');
  const legs = page.getByTestId('leg-row');
  await expect(legs).toHaveCount(3);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(1);

  // undone in one step, and done again
  await page.keyboard.press('Control+z');
  await expect(row).toHaveCount(0);
  await expect(bets).toHaveCount(3);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.type, b.stake, b.rolloverId])).toEqual([1, 2, 3].map(() => ['solo', 100, null]));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  for (const i of [0, 1, 2]) await tick(i);
  // slow deletes: the bets put together leave the table at once, so a leg being typed is never lost
  await page.route(/\/api\/bets\/[^/]+$/, async (r) => {
    if (r.request().method() === 'DELETE') await new Promise((done) => setTimeout(done, 800));
    await r.continue();
  });
  await bar.getByRole('button', { name: 'Ladder…' }).click();
  await bar.getByLabel('Ladder stake').fill('100');
  await bar.getByLabel('Keep the bets too').uncheck();
  await bar.getByRole('button', { name: 'Start ladder' }).click();
  await expect(legs).toHaveCount(3);
  await expect(bets).toHaveCount(1);

  // a leg typed while it plays, in American odds
  await row.getByTestId('ladder-add-leg').click();
  await page.getByLabel('New leg', { exact: true }).fill(`${tag} Murray 5 ast`);
  await page.getByLabel('New leg odds').fill('-200');
  await expect(page.getByTestId('add-leg-preview')).toContainText(/4\.46 → 6\.69, pays H\$\s669,00/);
  await saved(page);
  await expect(page.getByLabel('New leg', { exact: true })).toHaveValue(`${tag} Murray 5 ast`);
  await page.getByTestId('add-leg-form').getByRole('button', { name: 'Add leg' }).click({ timeout: 5000 });
  await expect(legs).toHaveCount(4);
  await expect(row.getByTestId('rollover-odds')).toHaveText('6.69');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await saved(page);

  // a bet logged since, ticked with the ladder, joins it
  await make('Booker 25 pts', 2);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await row.locator('td').first().click({ modifiers: ['Control'] });
  await bets.filter({ hasText: 'Booker' }).locator('td').first().click({ modifiers: ['Control'] });
  await bar.getByRole('button', { name: 'Ladder…' }).click();
  await bar.getByRole('button', { name: 'Add to ladder' }).click();
  // its pick is copied: the bet itself stays
  await expect(bets.filter({ hasText: 'Booker' })).toHaveCount(2);
  await expect(legs).toHaveCount(5);
  await expect(row.getByTestId('rollover-odds')).toHaveText('13.38');

  // one leg won: still playing; one lost: over
  const settle = async (text: string, r: string) => {
    const leg = legs.filter({ hasText: text });
    await leg.hover();
    await leg.getByRole('button', { name: new RegExp(r) }).first().click();
  };
  await settle('Blazers', 'Won');
  await expect(row).toHaveAttribute('data-outcome', 'pending');
  await settle('Flagg', 'Lost');
  await expect(row).toHaveAttribute('data-outcome', 'lost');
  await expect(row.getByTestId('profit')).toContainText(/H\$\s100,00/);
  await saved(page);
  const all = await betsTagged(request, tag);
  expect(all).toHaveLength(2);
  expect(all.find((b) => !b.rolloverId)).toMatchObject({ result: 'pending', stake: 100, odds: 2 });
  expect(all.find((b) => b.rolloverId)).toMatchObject({ result: 'lost', stake: 100, odds: 13.38 });
});
