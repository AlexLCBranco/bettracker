// BT-78: a soccer game reads "Home x Away", basketball (and a game with no sport) stays "Away @ Home".
import { betsTagged, createBet, expect, test } from './helpers';

test('BT-78: a soccer row shows " x ", an NBA row " @ ", in the table, the legs, Games and the game editor', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-06', gameDate: '2000-01-06' };
  const fla = `${tag}Fla`;
  const soccer = await createBet(request, { ...day, betText: `${tag} soccer`, legs: [{ sport: 'Football', game: `${fla} @ Palmeiras`, selection: 'Fla ML', odds: 2 }] });
  const nba = await createBet(request, { ...day, betText: `${tag} nba`, legs: [{ sport: 'NBA', game: `${tag}Celtics x Warriors`, selection: 'Celtics ML', odds: 2 }] });
  const none = await createBet(request, { ...day, betText: `${tag} none`, legs: [{ sport: '', game: `${tag}A vs B`, selection: 'A', odds: 2 }] });
  const combo = await createBet(request, {
    ...day,
    betText: `${tag} combo`,
    type: 'combination',
    odds: 4,
    legs: [
      { sport: 'Soccer', game: `${tag}Santos vs Gremio`, selection: 'Santos', odds: 2 },
      { sport: 'NBA', game: `${tag}Lakers vs Nets`, selection: 'Lakers', odds: 2 },
    ],
  });
  // saving did not change: every game is stored "A vs B"
  expect((await betsTagged(request, tag)).flatMap((b) => b.legs.map((l) => l.game)).sort()).toEqual([`${tag}A vs B`, `${tag}Celtics vs Warriors`, `${fla} vs Palmeiras`, `${tag}Lakers vs Nets`, `${tag}Santos vs Gremio`].sort());

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  const game = (b: { id: string }) => row(b).getByRole('button', { name: 'Edit Game', exact: true });
  await expect(game(soccer)).toHaveText(`${fla} x Palmeiras`);
  await expect(game(nba)).toHaveText(`${tag}Celtics @ Warriors`);
  await expect(game(none)).toHaveText(`${tag}A @ B`);
  // both games spelled out, each in its sport's order; the football one is followed by its own SS and FM marks
  await expect(row(combo).getByTestId('game-of-several')).toHaveText([`${tag}Santos x GremioSSFM`, `${tag}Lakers @ Nets`]);
  await expect(row(combo).getByTestId('several-games')).toHaveCount(0);
  // same row height for both sports
  expect((await row(soccer).boundingBox())!.height).toBe((await row(nba).boundingBox())!.height);

  // the game editor: the sport's separator and its hint; the game is suggested the same way
  await game(soccer).dblclick();
  const editor = page.getByTestId('game-editor');
  const box = editor.getByRole('combobox', { name: 'Game' });
  await expect(box).toHaveValue(`${fla} x Palmeiras`);
  await expect(box).toHaveAttribute('placeholder', 'Home x Away');
  await box.fill(fla);
  await expect(page.getByRole('option', { name: `${fla} x Palmeiras` })).toBeVisible();
  await page.keyboard.press('Escape'); // the suggestions
  if (await editor.count()) await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await game(nba).dblclick();
  await expect(editor.getByRole('combobox', { name: 'Game' })).toHaveValue(`${tag}Celtics @ Warriors`);
  await expect(editor.getByRole('combobox', { name: 'Game' })).toHaveAttribute('placeholder', 'Away @ Home');
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);

  // Games involved
  await page.getByTestId('day-header').getByTestId('day-games-toggle').click();
  const names = page.getByTestId('game-row').getByTestId('game-name');
  await expect(names).toHaveText([`${tag}Santos x Gremio`, `${tag}Lakers @ Nets`, `${tag}A @ B`, `${tag}Celtics @ Warriors`, `${fla} x Palmeiras`], { ignoreCase: true });
});
