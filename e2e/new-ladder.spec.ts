// Starting a ladder: from any win or any amount, in R$, B$ or H$, its first bet now or later; a bonus ladder goes on in R$.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const window_ = (page: Page) => page.getByRole('dialog', { name: 'New ladder' });
const waiting = (page: Page, amount: RegExp) => page.getByTestId('ladder-waiting').filter({ hasText: amount });
/** An amount no other test or bet has. */
const odd = () => Number(`${1000 + Math.floor(Math.random() * 8000)}.${10 + Math.floor(Math.random() * 89)}`);
const shown = (n: number) => new RegExp(n.toLocaleString('pt-BR', { minimumFractionDigits: 2 }).replace('.', '\\.'));
const seeds = async (request: APIRequestContext) => ((await (await request.get('/api/units')).json()) as { ladderSeeds: { id: string; amount: number }[] }).ladderSeeds;
const clear = async (request: APIRequestContext, amount: number) => {
  for (const s of await seeds(request)) if (s.amount === amount) await request.delete('/api/ladder-seeds', { data: { id: s.id } });
};

test('any amount, bet later, in H$: it waits whatever the filter, then its first bet starts it and the notice shows it', async ({ page, request, tag }) => {
  const amount = odd();
  try {
    await page.goto('/ladders');
    await page.getByRole('button', { name: 'New ladder' }).click();
    const w = window_(page);
    await w.getByRole('radio', { name: 'Any amount' }).click();
    await w.getByRole('button', { name: 'Start ladder' }).click();
    await expect(w.getByRole('alert')).toHaveText('Type the amount it starts with');
    await w.getByLabel('Starts with').fill(String(amount));
    await w.getByLabel('Money', { exact: true }).selectOption('hypothetical');
    await w.getByLabel('Goal amount').fill('9000');
    await w.getByRole('button', { name: 'Start ladder' }).click();
    await expect(w).toBeHidden();
    const line = waiting(page, shown(amount));
    await expect(line).toContainText('H$');
    await expect(line).toContainText(/goal H\$\s9\.000,00/);

    // removed, undone, and still there after a reload
    await line.getByRole('button', { name: 'Remove' }).click();
    await expect(line).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(line).toBeVisible();
    await page.reload();
    await expect(line).toBeVisible();

    await line.getByRole('button', { name: 'Add first bet' }).click();
    const form = page.getByRole('dialog', { name: 'New bet' });
    await expect(form.getByLabel('Ladder', { exact: true })).toBeChecked();
    await expect(form.getByLabel('Stake')).toHaveValue(String(amount));
    await form.getByLabel('Odds', { exact: true }).fill('2');
    await form.getByLabel('Bet text').fill(`${tag} one`);
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(line).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('Ladder started in H$');
    await page.getByRole('button', { name: 'Show it' }).click();
    const row = page.getByTestId('rollover-row').filter({ hasText: `${tag} one` });
    await expect(row).toHaveAttribute('data-selected', 'true');
    await expect(row.getByTestId('ladder-goal')).toHaveText(/of H\$\s9\.000,00/);
    await saved(page);
    const [bet] = await betsTagged(request, tag);
    expect(bet).toMatchObject({ money: 'hypothetical', stake: amount });
    expect((await seeds(request)).some((s) => s.id === bet!.rolloverId)).toBe(true);
  } finally {
    await clear(request, amount);
  }
});

test('a bonus ladder: rung 2 is the winnings only, in R$, and taking it counts them', async ({ page, request, tag }) => {
  await page.goto('/ladders');
  await page.getByRole('button', { name: 'New ladder' }).click();
  const w = window_(page);
  await w.getByRole('radio', { name: 'Any amount' }).click();
  await w.getByLabel('Starts with').fill('100');
  await w.getByLabel('Money', { exact: true }).selectOption('bonus');
  await w.getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Odds', { exact: true }).fill('3');
  await form.getByLabel('Bet text').fill(`${tag} one`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  const row = page.getByTestId('rollover-row').filter({ hasText: tag });
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(row.getByTestId('ladder-strip')).toHaveText(/^B\$\s100,00 → R\$\s200,00 → next rung: R\$\s200,00$/);
  await row.getByTestId('next-rung').click();
  const rung = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(rung.getByLabel('Stake')).toHaveValue('200');
  await expect(rung.getByTestId('money-locked')).toContainText('R$');
  await rung.getByLabel('Odds', { exact: true }).fill('2');
  await rung.getByLabel('Bet text').fill(`${tag} two`);
  await rung.getByRole('button', { name: 'Save', exact: true }).click();
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(row.getByTestId('take')).toHaveText(/Take R\$\s400,00/);
  await row.getByTestId('take').click();
  await expect(row.getByTestId('profit')).toHaveText(/\+R\$\s400,00/);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.money).sort()).toEqual(['bonus', 'real']);
});

test('from wins: a cash-out becomes rung 1 and opens rung 2; a won rollover starts one from its row and from the window', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} cashed`, stake: 100, odds: 3, result: 'cash-out', cashout: 160 });
  for (const [i, stake, odds] of [[1, 100, 1.5], [2, 150, 1.2]] as const) await createBet(request, { betText: `${tag} leg${i}`, stake, odds, result: 'won', rolloverId: `ro-${tag}` });
  await page.goto('/ladders');
  await page.getByRole('button', { name: 'New ladder' }).click();
  const w = window_(page);
  await w.getByRole('radio', { name: 'From a win' }).click();
  await w.getByLabel('Search your wins').fill(tag);
  await expect(w.getByRole('option')).toHaveCount(2);
  await w.getByRole('option').filter({ hasText: 'Cash-out' }).click();
  await expect(w.getByLabel('Starts with')).toHaveValue('160');
  await w.getByRole('button', { name: 'Add rung 2' }).click();
  const rung = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(rung.getByLabel('Stake')).toHaveValue('160');
  await rung.getByLabel('Odds', { exact: true }).fill('2');
  await rung.getByLabel('Bet text').fill(`${tag} second`);
  await rung.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('rollover-row').filter({ hasText: `${tag} second` }).getByTestId('type')).toHaveText('Ladder ×2');

  // the rollover: put aside for later, then no longer offered
  await page.getByRole('button', { name: 'New ladder' }).click();
  await w.getByRole('radio', { name: 'From a win' }).click();
  await w.getByLabel('Search your wins').fill(tag);
  await w.getByRole('option').filter({ hasText: 'Rollover' }).click();
  await expect(w.getByLabel('Starts with')).toHaveValue('180');
  await w.getByRole('button', { name: 'Start ladder' }).click();
  const line = page.getByTestId('ladder-waiting').filter({ hasText: tag });
  await expect(line).toContainText(/R\$\s180,00/);
  await page.getByRole('button', { name: 'New ladder' }).click();
  await w.getByRole('radio', { name: 'From a win' }).click();
  await w.getByLabel('Search your wins').fill(tag);
  await expect(w.getByRole('option')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await line.getByRole('button', { name: 'Remove' }).click();
  await expect(line).toHaveCount(0);
  await saved(page);

  // and from its own row
  await page.goto('/');
  await page.getByLabel('Search bets').fill(`${tag} leg1`);
  const shot = page.locator(`[data-rollover-id="ro-${tag}"]`);
  await shot.hover();
  await shot.getByTestId('rollover-start-ladder').click();
  await saved(page);
  await page.goto('/ladders');
  await line.getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByTestId('from-win')).toContainText('All of it rides.');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} climbs`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await page.goto('/ladders');
  await expect(page.getByTestId('rollover-row').filter({ hasText: `${tag} climbs` }).getByTestId('ladder-from')).toContainText(`${tag} leg1`, { ignoreCase: true });
});

test('from pending bets: their picks are copied on a stake of its own and the bets stay, or they become the ladder; the notice shows a hidden one', async ({ page, request, tag }) => {
  const make = (text: string, odds: number) => createBet(request, { betText: `${tag} ${text}`, odds, stake: 100, money: 'hypothetical', legs: [{ selection: `${tag} ${text}`, odds }] });
  for (const [t, o] of [['Blazers', 1.58], ['Flagg', 1.72], ['Jokic', 1.64], ['Alone', 2]] as const) await make(t, o);
  await page.goto('/ladders');
  const w = window_(page);
  const start = async (...texts: string[]) => {
    await page.getByRole('button', { name: 'New ladder' }).click();
    await w.getByRole('radio', { name: 'From pending bets' }).click();
    await w.getByRole('button', { name: 'Start ladder' }).click();
    await expect(w.getByRole('alert')).toHaveText('Pick the pending bet it starts from');
    await w.getByLabel('Search your pending bets').fill(tag);
    for (const t of texts) await w.getByRole('option', { name: `${tag} ${t}` }).click();
  };
  await start('Blazers', 'Flagg', 'Jokic');
  await expect(w.getByLabel('Starts with')).toHaveValue('');
  await w.getByRole('button', { name: 'Start ladder' }).click();
  await expect(w.getByRole('alert')).toHaveText('Type what the ladder starts with');
  await w.getByLabel('Starts with').fill('20');
  await w.getByLabel('Goal amount').fill('9000');
  await expect(w.getByTestId('pending-plan')).toContainText(/3 legs @ 4\.46: H\$\s20,00 pays H\$\s89,20/);
  await w.getByRole('button', { name: 'Start ladder' }).click();
  await expect(w).toBeHidden();
  // the money filter is on Real
  await page.getByRole('button', { name: 'Show it' }).click();
  const row = page.getByTestId('rollover-row').filter({ hasText: `${tag} Blazers` });
  await expect(row.getByTestId('ladder-legs')).toHaveText('3 legs');
  await expect(row.getByTestId('ladder-goal')).toHaveText(/of H\$\s9\.000,00/);
  await saved(page);

  await start('Alone');
  await w.getByLabel('Starts with').fill('30');
  await w.getByLabel('Keep the original bet too').uncheck();
  await w.getByRole('button', { name: 'Start ladder' }).click();
  await expect(page.getByTestId('rollover-row').filter({ hasText: `${tag} Alone` })).toHaveAttribute('data-outcome', 'pending');
  await saved(page);
  const all = await betsTagged(request, tag);
  expect(all.map((b) => [b.stake, b.legs.length, !!b.rolloverId]).sort()).toEqual([[100, 1, false], [100, 1, false], [100, 1, false], [20, 3, true], [30, 1, true]]);
});
