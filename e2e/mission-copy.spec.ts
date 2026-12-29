// "Copy from a bet…" in a mission's "Build the bets": a logged bet's legs as picks.
import { betsTagged, createBet, expect, newMission, test } from './helpers';

test('a logged combination fills the empty rows of the builder, and stays as it was', async ({ page, request, tag }) => {
  const made = await createBet(request, {
    betText: `${tag} combo`, book: tag, type: 'combination', odds: 4.5, stake: 7, placedDate: '1999-12-01', gameDate: '1999-12-01',
    legs: [{ sport: 'Tennis', game: '', market: 'Moneyline', selection: `${tag} one`, odds: 2 }, { sport: 'Tennis', game: '', market: 'Moneyline', selection: `${tag} two`, odds: 2.25 }],
  });
  const dutch = `${tag}-d`;
  for (const side of ['x', 'y']) await createBet(request, { betText: `${tag} dutch ${side}`, book: tag, dutchId: dutch, placedDate: '1999-12-01', gameDate: '1999-12-01' });
  const m = await newMission(page, tag, '50', async () => {});
  await m.getByRole('button', { name: 'Build', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Build the bets' });
  await box.getByLabel('Pick 1 selection').fill(`${tag} typed`);
  await box.getByLabel('Pick 1 odds').fill('1.8');
  await box.getByLabel('Pick 2 tier').selectOption('major');

  await box.getByRole('button', { name: 'Copy from a bet…' }).click();
  await box.getByLabel('Search bets to copy').fill(tag);
  await expect(box.getByTestId('copy-row')).toHaveCount(1); // no dutch
  await box.getByTestId('copy-row').click();
  await expect(box.getByTestId('copy-list')).toHaveCount(0);

  await expect(box.getByTestId('builder-pick')).toHaveCount(3);
  await expect(box.getByLabel('Pick 1 selection')).toHaveValue(`${tag} typed`);
  await expect(box.getByLabel('Pick 2 selection')).toHaveValue(`${tag} one`);
  await expect(box.getByLabel('Pick 2 tier')).toHaveValue('major');
  await expect(box.getByLabel('Pick 2 sport')).toHaveValue('Tennis');
  await expect(box.getByLabel('Pick 3 selection')).toHaveValue(`${tag} two`);
  await expect(box.getByLabel('Pick 3 odds')).toHaveValue('2.25');
  await box.getByRole('radio', { name: 'Round robin pairs' }).check();
  await expect(box.getByTestId('builder-bet')).toHaveCount(3);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-copy.png` });
  expect((await betsTagged(request, tag)).find((b) => b.id === made.id)).toEqual(made);
});
