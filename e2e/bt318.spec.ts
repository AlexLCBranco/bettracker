// BT-318: an NBA player's page starts with his face, his number and who he is; a name the app cannot place has neither.
// The players are the saved ones the local server reads (PLAYERS_FILE, tests/fixtures/players.json).
import { createBet, expect, test } from './helpers';

const FACE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('BT-318: the face and the line on a player’s page; an unknown name has neither', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live players file is not the test’s');
  if (!process.env.SHOT) await page.route('https://a.espncdn.com/**', (r) => r.fulfill({ contentType: 'image/png', body: FACE }));
  const unknown = `Zz${tag.replace(/[^a-z]/g, '')}`;
  for (const name of ['Acuff', unknown]) await createBet(request, { book: tag, legs: [{ sport: 'NBA', game: 'Mavericks vs Kings', market: 'PTS', selection: `${name} 25 pts` }] });
  await createBet(request, { book: tag, legs: [{ sport: 'Football', game: 'Flamengo vs Santos', market: 'Goals', selection: 'Acuff 1 goal' }] });
  const open = (id: string) => page.goto(`/analytics?tab=who&id=${encodeURIComponent(id)}`);

  await open('nba|acuff');
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');
  const face = page.getByTestId('who-face');
  await expect(face.getByRole('img', { name: 'Darius Acuff Jr.' })).toBeVisible();
  await expect.poll(() => face.getByRole('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(face).toContainText('#5');
  const bio = page.getByTestId('who-bio');
  await expect(bio).toHaveText(/^SAC·\d+·Rookie·Draft 2026, pick 7·Arkansas 2025-26·Detroit, MI$/);
  await expect(bio.getByRole('link')).toHaveText(['SAC', 'Draft 2026, pick 7', 'Arkansas 2025-26']);
  // at the left of the name, the line under it
  const [f, n, b] = await Promise.all([face, page.getByTestId('who-name'), bio].map(async (l) => (await l.boundingBox())!));
  expect(f!.x + f!.width).toBeLessThan(n!.x);
  expect(b!.y).toBeGreaterThanOrEqual(n!.y + n!.height);
  // no taller than the lines beside it: the tables under it stay where their popups have room (BT-214)
  expect(f!.height).toBeLessThanOrEqual(74);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-318.png` });

  const asked = page.waitForResponse('**/api/player-bio?*');
  await open(`nba|${unknown.toLowerCase()}`);
  expect((await (await asked).json()).player).toBeNull();
  await expect(page.getByTestId('who-name')).toHaveText(unknown);
  await expect(face).toHaveCount(0);
  await expect(bio).toHaveCount(0);

  // the same name in another sport is not asked for
  await open('football|acuff');
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');
  await expect(bio).toHaveCount(0);
});
