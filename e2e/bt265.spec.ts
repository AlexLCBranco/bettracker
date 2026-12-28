// BT-265: "Copy from a bet…" fills the next empty leg; the legs typed or copied before stay.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const LADDER = { goalRungs: null, goalAmount: null, taken: false };

test('BT-265: leg 1 typed, a copy goes in leg 2, the next one in a new leg 3; each original has its own tick', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: `lad-${tag}`, ladder: LADDER });
  await createBet(request, { betText: `${tag} Rockets ML`, odds: 1.8, legs: [{ sport: 'NBA', game: 'Rockets vs Suns', market: 'Moneyline', selection: `${tag} Rockets ML`, odds: 1.8 }] });
  await createBet(request, { betText: `${tag} Grizzlies ML`, odds: 2, legs: [{ sport: 'NBA', game: 'Grizzlies vs Heat', market: 'Moneyline', selection: `${tag} Grizzlies ML`, odds: 2 }] });
  await page.goto('/ladders');
  const form = page.getByTestId('rung-form');
  await form.getByLabel('Leg 1 selection').fill(`${tag} Chelsea G`);
  await form.getByLabel('Leg 1 odds').fill('1.5');
  const copy = async (text: string) => {
    await form.getByTestId('copy-from-bet').click();
    await form.getByLabel('Search bets to copy').fill(`${tag} ${text}`);
    await form.getByTestId('copy-row').click();
  };
  await copy('Rockets');
  await expect(form.getByLabel('Leg 1 selection')).toHaveValue(`${tag} Chelsea G`);
  await expect(form.getByLabel('Leg 2 selection')).toHaveValue(`${tag} Rockets ML`);
  await expect(form.getByLabel('Leg 2 game')).toHaveValue('Rockets vs Suns');
  await expect(form.getByLabel('Rung odds')).toHaveValue('2.7');
  await copy('Grizzlies');
  await expect(form.getByTestId('leg-row')).toHaveCount(3);
  await expect(form.getByLabel('Leg 3 selection')).toHaveValue(`${tag} Grizzlies ML`);
  await expect(form.getByLabel('Rung odds')).toHaveValue('5.4');
  const lines = form.getByTestId('copied-from');
  await expect(lines).toHaveText([/Rockets ML/, /Grizzlies ML/]);
  // a leg taken off takes its line, and its original's tick, with it
  await lines.nth(1).getByLabel('Delete the original on save').check();
  await expect(lines.nth(0).getByLabel('Delete the original on save')).not.toBeChecked();
  await form.getByRole('button', { name: 'Remove leg 3' }).click();
  await expect(lines).toHaveCount(1);
  await copy('Grizzlies');
  await expect(lines.nth(1).getByLabel('Delete the original on save')).toBeChecked();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-265.png` });
  await page.getByTestId('place-rung').click();
  await expect(page.getByTestId('next-rung-column')).toContainText('being played');
  await saved(page);
  await expect(async () => {
    const now = await betsTagged(request, tag);
    expect(now.find((b) => b.type === 'combination')).toMatchObject({ odds: 5.4, legs: [{ selection: `${tag} Chelsea G` }, { selection: `${tag} Rockets ML` }, { selection: `${tag} Grizzlies ML` }] });
    expect(now.filter((b) => !b.rolloverId).map((b) => b.betText)).toEqual([`${tag} Rockets ML`]);
  }).toPass();

  // the rung being played: what is typed there stays too
  const add = page.getByTestId('add-leg-form');
  await add.getByLabel('New leg', { exact: true }).fill(`${tag} Spurs ML`);
  await add.getByTestId('copy-from-bet').click();
  await add.getByLabel('Search bets to copy').fill(`${tag} Rockets`);
  await add.getByTestId('copy-row').click();
  await expect(add.getByLabel('New leg', { exact: true })).toHaveValue(`${tag} Spurs ML`);
  await expect(add.getByLabel('New leg 2', { exact: true })).toHaveValue(`${tag} Rockets ML`);
});
