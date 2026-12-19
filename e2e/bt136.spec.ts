// BT-136: a batch's legs logged as real bets: from one leg, parts of a combo or a PP, through the app's own form; the
// marks and links, and a result offered to the other side, never copied.
import type { APIRequestContext, Page } from '@playwright/test';
import type { Bet } from '../src/lib/types';
import { betsTagged, createBet, expect, saved, test } from './helpers';

type Saved = { id: string; name: string; legs: { id: string; result: string }[] };
const readBatch = async (request: APIRequestContext, id: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((b) => b.id === id)!;
const legRow = (page: Page, id: string) => page.locator(`[data-leg-id="${id}"]`);
const form = (page: Page) => page.getByRole('dialog', { name: 'New bet' });
const offer = (page: Page) => page.getByTestId('result-offer');

async function make(request: APIRequestContext, tag: string) {
  const res = await request.post('/api/pp', {
    data: {
      name: `${tag} batch`, placedDate: '2000-01-01', book: tag, stake: 0.5, money: 'hypothetical',
      legs: [
        { id: 'kane', sport: 'Football', market: 'Shots', selection: `${tag} Kane 2+`, odds: 1.9, tier: 'major', game: `${tag} G1`, note: 'shoots a lot' },
        { id: 'shot', sport: 'NBA', market: 'Points', selection: `${tag} LeBron`, odds: 3.5, tier: 'shot', game: `${tag} G2` },
        { id: 'twin', selection: `${tag} Bayern`, odds: 2, tier: 'shot', game: `${tag} G1` },
        { id: 'combo', selection: `${tag} Barca + ${tag} Real`, odds: 3.1, tier: 'major', parts: [{ selection: `${tag} Barca`, odds: 1.6, game: `${tag} G3`, date: '2000-01-03' }, { selection: `${tag} Real`, odds: 2.2, game: `${tag} G4` }] },
      ],
      tickets: [{ id: 't1', number: 1, legIds: ['kane', 'shot', 'combo'], placed: true, stake: 0.5 }],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as Saved;
}

test('BT-136: a Major, then a combo part with a shot, go in the Bets log; the batch stays as it was', async ({ page, request, tag }) => {
  // the last bet says which money a new one starts in: real, though the batch is hypothetical
  await createBet(request, { betText: `${tag} last`, money: 'real' });
  const b = await make(request, tag);
  const before = await readBatch(request, b.id);
  await page.goto(`/pp/${b.id}`);
  const summary = await page.getByTestId('batch-summary').textContent();

  // cancelled: nothing logged
  await legRow(page, 'kane').getByTestId('bet-this').click();
  await expect(form(page).getByLabel('Selection')).toHaveValue(`${tag} Kane 2+`);
  await page.keyboard.press('Escape');
  await expect(form(page)).toHaveCount(0);
  expect(await betsTagged(request, tag)).toHaveLength(1);
  await expect(page.getByTestId('leg-bet')).toHaveCount(0);

  await legRow(page, 'kane').getByTestId('bet-this').click();
  await expect(form(page).getByTestId('from-pp')).toContainText('Real (R$)');
  await expect(form(page).getByLabel('Money')).toHaveValue('real');
  await expect(form(page).getByLabel('Odds', { exact: true })).toHaveValue('1.90');
  await expect(form(page).getByLabel('Book')).toHaveValue(tag);
  await expect(form(page).getByLabel('Pre note')).toHaveValue('shoots a lot');
  await form(page).getByLabel('Stake').fill('50');
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await expect(legRow(page, 'kane').getByTestId('leg-bet')).toContainText('50,00');
  await expect(legRow(page, 'kane').getByTestId('leg-bet')).toContainText('@ 1.90');

  // a part of the combo with a shot
  await page.getByLabel(`Pick part ${tag} Barca`).check();
  await expect(page.getByTestId('pick-bar')).toContainText('1 leg · 1.60');
  await page.getByLabel(`Pick ${tag} LeBron`).check();
  await expect(page.getByTestId('pick-bar')).toContainText('2 legs · 5.60 estimated');
  await page.getByRole('button', { name: 'Bet these' }).click();
  await expect(form(page).getByTestId('leg-row')).toHaveCount(2);
  await expect(form(page).getByLabel('Odds', { exact: true })).toHaveValue('5.60');
  await expect(form(page).getByTestId('total-odds-estimated')).toBeVisible();
  await expect(form(page).getByLabel('Game date')).toHaveValue('03/01/2000');
  await form(page).getByLabel('Stake').fill('20');
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await expect(page.getByTestId('pick-bar')).toHaveCount(0);
  await saved(page);

  const bets = (await betsTagged(request, tag)).filter((x) => !x.betText.includes('last'));
  const solo = bets.find((x) => x.type === 'solo')!;
  const combo = bets.find((x) => x.type === 'combination')!;
  expect(bets).toHaveLength(2);
  expect(solo).toMatchObject({ stake: 50, odds: 1.9, money: 'real', book: tag, result: 'pending' });
  expect(solo.legs[0]).toMatchObject({ sport: 'Football', game: `${tag} G1`, market: 'Shots', selection: `${tag} Kane 2+` });
  expect(combo).toMatchObject({ stake: 20, odds: 5.6, money: 'real', gameDate: '2000-01-03' });
  expect(combo.legs.map((l) => [l.selection, l.odds]).sort()).toEqual([[`${tag} Barca`, 1.6], [`${tag} LeBron`, 3.5]]);

  // the batch did not change, and the marks open their bets
  expect(await readBatch(request, b.id)).toEqual(before);
  await expect(page.getByTestId('batch-summary')).toHaveText(summary!);
  await legRow(page, 'combo').getByTestId('leg-bet').click();
  const edit = page.getByRole('dialog', { name: 'Edit bet' });
  await expect(edit.getByLabel('Stake')).toHaveValue('20');
  await page.keyboard.press('Escape');

  // an open bet on the same leg warns, and two bets from one leg are counted; same-game legs say the odds are a guess
  await page.getByLabel(`Pick ${tag} Kane 2+`).check();
  await page.getByLabel(`Pick ${tag} Bayern`).check();
  await page.getByRole('button', { name: 'Bet these' }).click();
  await expect(form(page).getByTestId('already-bet')).toContainText(`${tag} Kane 2+`);
  await expect(form(page).getByTestId('same-game-guess')).toBeVisible();
  await form(page).getByLabel('Stake').fill('5');
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(legRow(page, 'kane').getByTestId('leg-bets')).toHaveText('2 bets');
  await saved(page);

  // counted on the Bets page, where the bet's menu opens the batch
  await page.goto('/');
  await page.getByLabel('Search bets').fill(`${tag} LeBron`);
  const row = page.locator(`[data-bet-id="${combo.id}"]`);
  await expect(row.getByTestId('bet-text')).toContainText(`${tag} LeBron`);
  await row.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Open the PP batch' }).click();
  await expect(page).toHaveURL(new RegExp(`/pp/${b.id}`));

  // a deleted bet takes its mark with it; a deleted batch leaves the bets
  await request.delete(`/api/bets/${combo.id}`);
  await page.reload();
  await expect(legRow(page, 'kane')).toBeVisible();
  await expect(legRow(page, 'combo').getByTestId('leg-bet')).toHaveCount(0);
  await request.delete(`/api/pp/${b.id}`);
  expect((await betsTagged(request, tag)).filter((x) => x.source)).toHaveLength(2);
});

test('BT-136: a PP bets its pending legs, and a whole combo is at the book’s price', async ({ page, request, tag }) => {
  const b = await make(request, tag);
  await page.goto(`/pp/${b.id}`);
  await legRow(page, 'combo').getByTestId('bet-this').click();
  await expect(form(page).getByTestId('leg-row')).toHaveCount(2);
  await expect(form(page).getByLabel('Odds', { exact: true })).toHaveValue('3.10');
  await expect(form(page).getByTestId('total-odds-estimated')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /Tickets/ }).click();
  await page.getByTestId('bet-this').click();
  await expect(form(page).getByTestId('leg-row')).toHaveCount(4);
  await expect(form(page).getByTestId('total-odds-estimated')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await betsTagged(request, tag)).toHaveLength(0);
});

test('BT-136: a result is offered to the other side and only done when accepted', async ({ page, request, tag }) => {
  const b = await make(request, tag);
  const link = (leg: string, text: string) => ({ kind: 'pp-legs', batch: b.id, count: 1, refs: [{ leg, at: 0, text }] });
  const kane = await createBet(request, { money: 'real', stake: 7, legs: [{ selection: `${tag} Kane 2+` }], source: link('kane', `${tag} Kane 2+`) });
  const shot = await createBet(request, { money: 'real', stake: 9, legs: [{ selection: `${tag} LeBron` }], source: link('shot', `${tag} LeBron`) });
  const bet = async (x: Bet) => (await betsTagged(request, tag)).find((y) => y.id === x.id)!.result;
  const leg = async (id: string) => (await readBatch(request, b.id)).legs.find((l) => l.id === id)!.result;

  await page.goto(`/pp/${b.id}`);
  await legRow(page, 'kane').getByRole('button', { name: 'Mark Won' }).click();
  await expect(offer(page)).toContainText('Also mark it on your bet');
  await saved(page);
  expect(await bet(kane)).toBe('pending');
  // dismissed: the bet stays; undone: there is nothing to offer any more
  await page.getByRole('button', { name: 'Dismiss the offer' }).click();
  await expect(offer(page)).toHaveCount(0);
  await page.keyboard.press('z');
  await legRow(page, 'kane').getByRole('button', { name: 'Mark Lost' }).click();
  await expect(offer(page)).toBeVisible();
  await page.keyboard.press('z');
  await expect(offer(page)).toHaveCount(0);

  // accepted, then taken back with Undo: the bet only
  await legRow(page, 'kane').getByRole('button', { name: 'Mark Lost' }).click();
  await offer(page).getByRole('button', { name: /Also mark it/ }).click();
  await saved(page);
  expect(await bet(kane)).toBe('lost');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await saved(page);
  expect([await bet(kane), await leg('kane')]).toEqual(['pending', 'lost']);
  await expect(offer(page)).toHaveCount(0);
  await page.keyboard.press('z');

  // two marked one after the other, accepted together
  await legRow(page, 'kane').getByRole('button', { name: 'Mark Won' }).click();
  await legRow(page, 'shot').getByRole('button', { name: 'Mark Lost' }).click();
  await offer(page).getByRole('button', { name: 'Also mark them on your 2 bets' }).click();
  await expect(offer(page)).toHaveCount(0);
  await saved(page);
  expect([await bet(kane), await bet(shot)]).toEqual(['won', 'lost']);

  // a reset never touches the bets
  page.once('dialog', (d) => void d.accept());
  await page.getByTestId('reset-results').click();
  await expect(page.getByTestId('reset-results')).toHaveCount(0);
  await saved(page);
  expect([await bet(kane), await bet(shot), await leg('kane')]).toEqual(['won', 'lost', 'pending']);

  // the other way round, from the Bets page
  await request.patch(`/api/bets/${kane.id}`, { data: { result: 'pending' } });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(`${tag} Kane`);
  const row = page.locator(`[data-bet-id="${kane.id}"]`);
  await row.getByRole('button', { name: 'Mark Void' }).click();
  await expect(offer(page)).toContainText('Also mark it on the PP batch');
  await saved(page);
  expect(await leg('kane')).toBe('pending');
  await offer(page).getByRole('button', { name: /Also mark it/ }).click();
  await saved(page);
  expect([await leg('kane'), await leg('shot')]).toEqual(['void', 'pending']);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await saved(page);
  expect([await leg('kane'), await bet(kane)]).toEqual(['pending', 'void']);
});
