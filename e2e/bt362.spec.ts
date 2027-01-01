// BT-362: a live bet on a team asks for the score coming in, and for no minutes; a player's bet still asks for both of its own.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

test('BT-362: a Live ML bet has "Score coming in" and no minutes; a player prop has both of its boxes', async ({ page, request, tag }) => {
  const word = tag.replace(/\W|\d/g, '');
  const ml = await createBet(request, { book: tag, betText: '', part: 'more', situation: 'live', legs: [{ sport: 'NBA', game: 'Spurs @ Hornets', market: 'Live ML', selection: 'Spurs', odds: 1.6 }] });
  const prop = await createBet(request, { book: tag, betText: '', part: 'more', situation: 'live', legs: [{ sport: 'NBA', game: 'Spurs @ Hornets', market: 'Points', selection: `Wemby${word} 4 pts` }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill('Hornets');
  await page.getByLabel('Search bets').blur();
  const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
  const form = page.getByRole('dialog', { name: 'Edit bet' });
  const edit = async (id: string) => {
    await row(id).hover();
    await row(id).getByRole('button', { name: 'Edit', exact: true }).click();
  };
  await edit(ml.id);
  const score = form.getByLabel('Part of game: score coming in');
  await expect(score).toHaveAttribute('placeholder', '48-52');
  await expect(form.getByText('Had coming in')).toHaveCount(0);
  await expect(form.getByText('Min coming in')).toHaveCount(0);
  await score.fill('48-52');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-362.png` });
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toHaveCount(0);
  await expect(row(ml.id).getByTestId('had')).toHaveText(' · was 48-52');
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === ml.id)!.legs[0]!.scoreIn).toBe('48-52');

  await rowMenu(row(ml.id), 'Score coming in…');
  const box = page.getByTestId('had-editor');
  await expect(box.getByText('Min coming in')).toHaveCount(0);
  await box.getByLabel('Score coming in').fill('101-99');
  await page.keyboard.press('Enter');
  await expect(row(ml.id).getByTestId('had')).toHaveText(' · was 101-99');

  await edit(prop.id);
  await expect(form.getByLabel('Part of game: had coming in')).toBeVisible();
  await expect(form.getByLabel('Part of game: min coming in')).toBeVisible();
  await expect(form.getByText('Score coming in')).toHaveCount(0);
});
