// BT-289: the INJURY label asks who and when he left: filled in from the game's substitutions where they say it, typed otherwise.
import type { ResultNote } from '../src/lib/results';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const DAY = '2026-12-25';
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '93-91']] };

test('BT-289: the injury chip says when he left, typed or by itself', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-03:00'));
  const make = (selection: string, over: Record<string, unknown>) => createBet(request, { book: tag, betText: selection, result: 'lost', placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2 }], ...over });
  const kolek = await make('Kolek 5 pts', {});
  const other = await make('Kuminga 15 pts', { gameDate: '2000-01-01', placedDate: '2000-01-01' });
  try {
    await page.goto('/');
    await page.getByRole('tab', { name: /^All/ }).click();
    await saved(page);
    const got = page.getByTestId('results-in').getByRole('button', { name: 'Got it' });
    await got.click();
    const row = (id: string) => page.locator(`[data-bet-id="${id}"]`);
    const label = async (id: string) => {
      await row(id).hover();
      await row(id).getByRole('button', { name: 'Label and actual result' }).click();
    };
    const box = page.getByTestId('injury-box');
    const save = page.getByTestId('annotator').getByRole('button', { name: 'Save' });

    // typed: no substitutions for this one
    await label(other.id);
    await expect(box).toHaveCount(0);
    await page.getByTestId('injury-button').click();
    await expect(box.getByLabel('Who got hurt')).toHaveValue('Kuminga');
    await expect(box.getByLabel('When he left')).toHaveValue('');
    await box.getByLabel('When he left').fill('2q 4:10');
    await box.getByLabel('About the injury').fill('ankle');
    await save.click();
    const chip = (id: string) => row(id).getByTestId('injury-chip');
    await expect(chip(other.id)).toHaveText('🩹Injury· left Q2 4:10');
    await expect(chip(other.id)).toHaveAttribute('title', /^Kuminga · left Q2 4:10 · ankle\n/);

    // by itself
    await label(kolek.id);
    await page.getByTestId('injury-button').click();
    await expect(box.getByLabel('Who got hurt')).toHaveValue('Kolek');
    await expect(box.getByLabel('When he left')).toHaveValue('Q2 9:48');
    await expect(box).toContainText('(from the box score)');
    // someone who was there at the end: nothing is said
    await box.getByLabel('Who got hurt').fill('Wembanyama');
    await expect(box.getByLabel('When he left')).toHaveValue('');
    await box.getByLabel('Who got hurt').fill('Kolek');
    await expect(box.getByLabel('When he left')).toHaveValue('Q2 9:48');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-289a.png` });
    await save.click();
    await expect(chip(kolek.id)).toHaveText('🩹Injury· left Q2 9:48');
    await saved(page);
    await page.reload();
    await expect(chip(kolek.id)).toHaveAttribute('title', /^Kolek · left Q2 9:48 \(from the box score\)\n/);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-289b.png` });
    const mine = async (text: string) => (await betsTagged(request, text)).find((b) => b.book === tag)!;
    expect((await mine('Kolek')).labelInjury).toEqual({ who: 'Kolek', left: 'Q2 9:48', box: true });

    // the label off: its details go with it
    await label(other.id);
    await page.getByTestId('injury-button').click();
    await expect(box).toHaveCount(0);
    await save.click();
    await expect(chip(other.id)).toHaveCount(0);
    await saved(page);
    expect((await mine('Kuminga')).labelInjury).toBeNull();
  } finally {
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
