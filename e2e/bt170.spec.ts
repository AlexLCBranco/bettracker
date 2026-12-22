// BT-170: the ladder card's title, rungs and legs are links, and it says which bet started the ladder, as the Bets page does.
import { createBet, expect, saved, test } from './helpers';
import { HOST, hostPage } from './kitHost';

const ladder = { goalRungs: null, goalAmount: null, taken: false };
/** The first game of tests/fixtures/nba-schedule.json. */
const NBA_GAME = 'Celtics @ Pistons';
const sel = (key: string) => `/bets?sel=${encodeURIComponent(key)}`;

test('BT-170: the card links to the ladder, its rung, its game and the dutch that started it; the links open there', async ({ page, request, tag }) => {
  const id = `${tag}-l`;
  for (const side of ['ad', 'trae']) await createBet(request, { dutchId: `${tag}-d`, stake: 50, odds: 3, result: 'won', legs: [{ sport: 'NBA', selection: `${tag} ${side}`, odds: 3 }] });
  await request.put('/api/dutch-notes', { data: { dutchId: `${tag}-d`, name: `${tag} AD or Trae` } });
  const rung = await createBet(request, {
    rolloverId: id,
    ladder,
    source: { kind: 'dutch-win', dutch: `${tag}-d` },
    type: 'combination',
    betText: `${tag} rung`,
    stake: 150,
    placedDate: '2026-10-20',
    gameDate: '2026-10-20',
    legs: [{ sport: 'NBA', game: NBA_GAME, selection: `${tag} nba leg`, odds: 1.5 }, { sport: 'Football', game: 'Flamengo x Palmeiras', selection: `${tag} other leg`, odds: 1.5 }],
  });
  await hostPage(page, `const a = await (await fetch(kit.ladderUrl(new URLSearchParams(location.search).get('id')))).json();
    show(jsxRuntime.jsx(kit.LadderCard, { ladder: a }));`);
  await page.goto(`${HOST}?id=${encodeURIComponent(id)}`);
  const card = page.getByTestId('ladder-card');
  await expect(card.getByTestId('ladder-name')).toHaveAttribute('href', sel(`rollover:${id}`));
  await expect(card.getByTestId('ladder-rung')).toHaveAttribute('href', sel(`bet:${rung.id}`));
  await expect(card.getByTestId('ladder-leg')).toHaveCount(1);
  await expect(card.getByTestId('ladder-leg')).toHaveText(`${tag} nba leg`);
  await expect(card.getByTestId('ladder-leg')).toHaveAttribute('href', 'https://gauntlet-home.vercel.app/?game=0022600001');
  await expect(card.getByTestId('ladder-origin')).toHaveText(`Started from: ${tag} AD or Trae dutch · both won`);
  await expect(card.getByTestId('ladder-from')).toHaveAttribute('href', sel(`dutch:${tag}-d`));
  if (process.env.SHOT) await card.screenshot({ path: `${process.env.SHOT}-170-card.png` });

  // the bets are old: the link still shows them, though the page opens on a short period
  const opened = page.waitForEvent('popup');
  await card.getByTestId('ladder-rung').click();
  const bets = await opened;
  const row = bets.locator(`[data-bet-id="${rung.id}"]`);
  await expect(row).toHaveAttribute('data-selected', 'true');
  const head = bets.locator(`[data-rollover-id="${id}"]`);
  await expect(head.getByTestId('ladder-origin')).toHaveText(`Started from: ${tag} AD or Trae dutch · both won`);
  await expect(bets.locator(`[data-leg-of="${rung.id}"]`).first().locator('[data-site=gameboard]')).toHaveAttribute('href', /\?game=0022600001$/);
  await expect(bets.locator(`[data-leg-of="${rung.id}"]`).nth(1).locator('[data-site=gameboard]')).toHaveCount(0);
  if (process.env.SHOT) await bets.screenshot({ path: `${process.env.SHOT}-170-bets.png` });
  await head.getByTestId('ladder-from').click();
  await expect(bets.locator(`[data-dutch-id="${tag}-d"]`)).toHaveAttribute('data-selected', 'true');
  await bets.close();

  // from the Ladders page the title and the rung open the Bets page, in place
  for (const [link, target] of [['ladder-name', head], ['rung-link', row]] as const) {
    await page.goto('/ladders');
    await page.getByTestId('ladders-open').locator(`[data-rollover-id="${id}"], [data-bet-id="${rung.id}"]`).getByTestId(link).click();
    await expect(page).toHaveURL(/\/bets$/);
    await expect(page.locator(target === head ? `[data-rollover-id="${id}"]` : `[data-bet-id="${rung.id}"]`)).toHaveAttribute('data-selected', 'true');
  }
});

test('BT-170: a ladder started from a won bet keeps that bet; one with no record says nothing', async ({ page, request, tag }) => {
  const won = await createBet(request, { betText: `${tag} winner`, stake: 100, odds: 2, result: 'won' });
  await createBet(request, { betText: `${tag} older`, rolloverId: `${tag}-old`, ladder });
  await page.goto('/ladders');
  await expect(page.locator(`[data-rollover-id="${tag}-old"]`)).toBeVisible();
  await expect(page.locator(`[data-rollover-id="${tag}-old"]`).getByTestId('ladder-origin')).toHaveCount(0);
  await page.getByRole('button', { name: 'New ladder' }).click();
  const dialog = page.getByRole('dialog', { name: 'New ladder' });
  await dialog.getByLabel('Search your wins').fill(`${tag} winner`);
  await dialog.locator(`[data-win]`).click();
  await dialog.getByRole('button', { name: 'Start ladder' }).click();
  await saved(page);
  const row = page.getByTestId('ladders-open').getByTestId('rollover-row').filter({ hasText: `${tag} winner` });
  await expect(row.getByTestId('ladder-origin')).toHaveText(`Started from: ${tag} winner · won`);
  await row.getByTestId('ladder-from').click();
  await expect(page.locator(`[data-bet-id="${won.id}"]`)).toHaveAttribute('data-selected', 'true');
});
