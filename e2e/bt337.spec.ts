// BT-337: a football bet on a half takes scorelines, and its row reads them; an NBA bet is as before.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

test('BT-337: the form speaks football, and the row says the score, what was needed and what was scored', async ({ page, request, tag }) => {
  const word = tag.replace(/\W|\d/g, '');
  const b = await createBet(request, { book: tag, betText: '', part: '2h', situation: 'live', legs: [{ sport: 'Soccer', game: `Chelsea vs Brighton${word}`, market: '2h G', selection: `Brighton${word} 2h G`, odds: 1.5 }] });
  const nba = await createBet(request, { book: tag, betText: '', part: '4q', situation: 'live', had: 26, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points', selection: `Wemby${word} 4 4q pts` }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(word);
  await page.getByLabel('Search bets').blur();
  const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
  const form = page.getByRole('dialog', { name: 'Edit bet' });
  const edit = async (id: string) => {
    await row(id).hover();
    await row(id).getByRole('button', { name: 'Edit', exact: true }).click();
  };
  await edit(b.id);
  const chips = form.getByRole('group', { name: 'Part of game' });
  await expect(chips.getByRole('button')).toHaveText(['Full game', '1H', '2H', 'ET', 'More']);
  await expect(form.getByText('Score coming in')).toBeVisible();
  await expect(form.getByText('Had coming in')).toHaveCount(0);
  const score = form.getByLabel('Part of game: score coming in');
  await expect(score).toHaveAttribute('placeholder', '0-0');
  await expect(form.getByLabel('What happened')).toHaveAttribute('placeholder', '2-1');
  await expect(form.getByTestId('actual-hint')).toHaveText('The final score, home first');
  await score.fill('nil');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form.getByRole('alert')).toContainText('Score coming in');
  await score.fill('0x1');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toHaveCount(0);
  await expect(row(b.id).getByTestId('had')).toHaveText(' · was 0-1 · needs 1 in the 2H');
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === b.id)!.legs[0]!.scoreIn).toBe('0-1');

  await page.reload();
  await page.getByLabel('Search bets').fill(word);
  await page.getByLabel('Search bets').blur();
  await edit(b.id);
  await expect(score).toHaveValue('0-1');
  await form.getByLabel('What happened').fill('1-2');
  await form.getByLabel('Result', { exact: true }).selectOption('won');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-337-form.png` });
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(row(b.id).getByTestId('had')).toHaveText(' · was 0-1 → 1-2 · needed 1 in the 2H · scored 1');
  await expect(row(b.id).getByTestId('actual')).toHaveCount(0);

  // from the row's menu too
  await rowMenu(row(b.id), 'Score coming in…');
  await page.getByTestId('had-editor').getByLabel('Score coming in').fill('1-1');
  await page.keyboard.press('Enter');
  await expect(row(b.id).getByTestId('had')).toHaveText(' · was 1-1 → 1-2 · needed 1 in the 2H · scored 1');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-337.png` });

  await expect(row(nba.id).getByTestId('had')).toContainText('needs 4 · has 26');
  await edit(nba.id);
  await expect(chips.getByRole('button')).toHaveText(['Full game', '1H', '2H', '1Q', '2Q', '3Q', '4Q', 'OT', 'More']);
  await expect(form.getByLabel('Part of game: had coming in')).toHaveValue('26');
  await expect(form.getByTestId('actual-hint')).toContainText('The number in the 4Q');
});
