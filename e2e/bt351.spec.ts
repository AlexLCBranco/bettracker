// BT-351: every page at the windows the owner uses (docs/NARROW.md): his 1280 x 1024 monitor, half of it, half of the big
// screen, and two sizes between. Nothing sideways, no text over text or cut, a top bar of two lines, every control in reach.
import { appendFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { clearEverything, DAY, everything } from './everything';
import { misfits } from './fit';
import { expect, test, viewMenu } from './helpers';

const SIZES: [number, number][] = [[1536, 890], [1366, 890], [1280, 890], [1280, 650], [960, 870], [960, 650], [640, 870], [640, 650]];

type Ids = Awaited<ReturnType<typeof everything>>;
/** A page: its address, what shows it is drawn, and what is pressed on it first. */
type Stop = [name: string, at: string | ((ids: Ids) => string), ready: string, press?: (page: Page, ids: Ids) => Promise<void>];
const click = (sel: string) => async (page: Page) => page.locator(sel).first().click();
const button = (name: string) => async (page: Page) => page.getByRole('button', { name, exact: true }).first().click();
const tab = (name: string | RegExp) => async (page: Page) => page.getByRole('tab', { name }).first().click();

const GROUPS: Record<string, Stop[]> = {
  'the Bets page': [
    ...(['today', 'all', 'open', 'planned', 'settled', 'banked'] as const).map((t): Stop => [`Bets, ${t}`, `/?tab=${t}`, t === 'planned' ? '[data-testid=bet-table]' : '[data-testid=bet-table] tr[data-key]']),
    ['Bets, descriptions and swings', '/?tab=all', 'tr[data-key]', async (page) => {
      await page.getByLabel('Descriptions').check();
      await page.getByLabel('Show total swing').check();
    }],
    ['Bets, filters', '/?tab=all', 'tr[data-key]', button('Filters')],
    ['Bets, keys', '/?tab=all', 'tr[data-key]', button('Keyboard shortcuts')],
    ['Bets, several rows', '/?tab=all', 'tr[data-key]', async (page) => page.keyboard.press('Control+a')],
    ['Bets, a row’s menu', '/?tab=open', 'tr[data-key]', async (page, ids) => page.locator(`tr[data-key="bet:${ids.solo}"] [data-col=profit]`).click({ button: 'right' })],
    ['the banked wins for a logged bet', '/?tab=open', 'tr[data-key]', async (page, ids) => {
      await page.locator(`tr[data-key="bet:${ids.solo}"] [data-col=profit]`).click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Put on a banked win…' }).click();
      await expect(page.getByTestId('put-on-bank')).toBeVisible();
    }],
    ['the money menu', '/?tab=all', 'tr[data-key]', click('[data-testid=view-menu]')],
    ['the banked list', '/?tab=all', 'tr[data-key]', click('[data-testid=banked]')],
    ['the books', '/analytics', '[data-testid=analytics-headline]', click('[data-testid=bankroll]')],
  ],
  'the Analytics page': [
    ...(['overview', 'dutches', 'combinations', 'cashouts', 'banked', 'who', 'spots'] as const).map((t): Stop => [`Analytics, ${t}`, `/analytics?tab=${t}`, '[role=tab]']),
    ['Analytics, calendar', '/analytics?tab=calendar', '[data-testid=calendar]'],
    ['Analytics, a day', '/analytics?tab=calendar', '[data-testid=calendar]', click(`[data-date="${DAY}"]`)],
    ['Analytics, a player', `/analytics?tab=who&id=${encodeURIComponent('nba|shai gilgeous-alexander')}`, '[data-testid=who-name]'],
  ],
  'the other pages': [
    ['Dutch tool', '/betting-tool', '[aria-label="Total stake"]'],
    ['Ladders', '/ladders', '[data-testid=ladder-climb]'],
    ['Ladders, a finished one', '/ladders', '[data-testid=finished-line]', click('[data-testid=finished-line]')],
    ['Ladders, sim', '/ladders?tab=sim', '[data-testid=sim-table]'],
    ['PP', '/pp', '[data-testid=batches]'],
    ['PP, new batch', '/pp', '[data-testid=batches]', button('New batch')],
    ...(['board', 'legs', 'tickets', 'build', 'stats'] as const).flatMap((t): Stop[] => [
      [`PP, ${t}`, (ids) => `/pp/${ids.batch}?tab=${t}`, '[data-testid=batch]'],
      ...(t === 'stats' || t === 'tickets' ? [] : [[`PP with none made, ${t}`, (ids: Ids) => `/pp/${ids.empty}?tab=${t}`, '[data-testid=batch]'] as Stop]),
    ]),
    ['PP, editing', (ids) => `/pp/${ids.batch}?tab=legs&edit=1`, '[data-testid=batch]'],
    ['Missions', '/missions', '[data-testid=mission]'],
    ['Missions, bets', '/missions', '[data-testid=mission]', async (page) => page.getByTestId('missions-finished-toggle').click()],
    ['Missions, stats', '/missions', '[data-testid=mission]', tab('Stats')],
    ['Bankroll', '/bankroll', '[data-testid=entries]'],
    ['Settings', '/settings', 'h1'],
  ],
  'the windows': [
    ['New bet', '/', 'tr[data-key]', button('Full form')],
    ['New bet, combination', '/', 'tr[data-key]', async (page) => {
      await button('Full form')(page);
      await page.getByRole('dialog', { name: 'New bet' }).getByLabel('Type', { exact: true }).selectOption('combination');
    }],
    ['Log dutch', '/betting-tool', '[aria-label="Total stake"]', async (page) => {
      for (const [i, name, odds] of [[1, 'Nuggets moneyline', '2.1'], [2, 'Thunder moneyline', '2.2'], [3, 'Shai Gilgeous-Alexander 30+ points', '4']] as const) {
        await page.getByLabel(`Selection ${i} name`).fill(name);
        await page.getByLabel(`Selection ${i} odds`).fill(odds);
      }
      await button('Log as bets')(page);
      await expect(page.getByRole('dialog', { name: 'Log dutch' })).toBeVisible();
    }],
    ['Edit dutch', '/?tab=settled', 'tr[data-key]', async (page, ids) => page.locator(`[data-dutch-id="${ids.dutch}"]`).getByRole('button', { name: 'Edit dutch' }).first().click()],
    ['Insert money', '/bankroll', '[data-testid=entries]', async (page) => page.keyboard.press('m')],
    ['New ladder', '/ladders', '[data-testid=ladder-climb]', button('New ladder')],
    ['New mission', '/missions', '[data-testid=mission]', button('New mission')],
    ['From the bet log', (ids) => `/pp/${ids.batch}?tab=board`, '[data-testid=board]', button('From the bet log…')],
    ['Build the bets', '/missions', '[data-testid=mission]', button('Build')],
  ],
};

test.beforeEach(async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.route('https://a.espncdn.com/**', (r) => r.abort());
  void [request, tag];
});
test.afterEach(async ({ request, tag }) => clearEverything(request, tag));

for (const [group, stops] of Object.entries(GROUPS))
  test(`BT-351: ${group} at every window`, async ({ page, request, tag }) => {
    test.setTimeout(240_000);
    const ids = await everything(request, tag);
    const only = process.env.ONLY && new RegExp(process.env.ONLY);
    const found: Record<string, string[]> = {};
    for (const [name, at, ready, press] of stops) {
      if (only && !only.test(name)) continue;
      await page.setViewportSize({ width: 1600, height: 890 });
      await page.goto(typeof at === 'string' ? at : at(ids));
      await expect(page.locator(ready).first(), name).toBeVisible();
      await press?.(page, ids);
      // WIDER=1: letters as wide as CI's Linux draws them, or wider
      if (process.env.WIDER) await page.addStyleTag({ content: '* { letter-spacing: 0.35px }' });
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        // a page may take a moment to settle at its new width
        let bad = await misfits(page);
        for (let i = 0; bad.length && i < (process.env.ONCE ? 1 : 12); i++) {
          await page.waitForTimeout(250);
          bad = await misfits(page);
        }
        for (const b of bad) (found[`${name}: ${b}`] ??= []).push(`${width}x${height}`);
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${name.replace(/\W+/g, '-')}-${width}x${height}.png`, fullPage: height > 800 });
      }
    }
    if (process.env.FOUND) appendFileSync(process.env.FOUND, Object.entries(found).map(([k, v]) => `${k} @ ${v.join(' ')}\n`).join(''));
    expect(found).toEqual({});
  });

test('BT-351: at 640 the names, odds, amounts and results stay, and "⋯" has the forms', async ({ page, request, tag }) => {
  const ids = await everything(request, tag);
  await page.setViewportSize({ width: 640, height: 870 });
  await page.goto('/?tab=all');
  const row = page.locator(`tr[data-key="bet:${ids.solo}"]`);
  await expect(row).toBeVisible();
  for (const col of ['odds', 'profit', 'result']) {
    const cell = row.locator(`[data-col=${col}], [data-testid=${col}]`).first();
    await expect(cell).toBeVisible();
    await expect(cell).not.toHaveText('');
  }
  // the Stake column is gone, its amount is under the +/-
  await expect(row.locator('[data-col=profit]')).toContainText('R$');
  await expect(page.getByRole('button', { name: 'Full form' })).toBeHidden();
  await page.getByTestId('quick-more').click();
  await expect(page.getByRole('button', { name: '+ Plan a bet' })).toBeVisible();
  expect(await misfits(page)).toEqual([]);
  await page.getByRole('button', { name: 'Full form' }).click();
  await expect(page.getByRole('dialog', { name: 'New bet' })).toBeVisible();
});

test('BT-351: what opens on a day of the calendar stays inside the window, at the side and scrolled', async ({ page, request, tag }) => {
  await everything(request, tag);
  for (const [width, height] of [[1280, 650], [960, 650], [640, 650]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/analytics?tab=calendar');
    // Sat, Sun, Mon, Tue: the sides of the grid
    for (const date of ['2026-10-17', '2026-10-18', '2026-10-19', '2026-10-20']) {
      const day = page.locator(`[data-testid=cal-cell][data-date="${date}"]`);
      await day.scrollIntoViewIfNeeded();
      await day.getByTestId('cal-btn-bets').hover();
      const tip = day.getByTestId('cal-tip');
      await expect(tip).toBeVisible();
      const b = (await tip.boundingBox())!;
      const at = `${date} at ${width}`;
      expect(b.x, at).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, at).toBeLessThanOrEqual(width);
      expect(b.y, at).toBeGreaterThanOrEqual(90);
      expect(b.y + b.height, at).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - document.documentElement.clientWidth), at).toBeLessThanOrEqual(1);
    }
  }
});

test('BT-351: the top bar stays at two lines with every wallet shown, long amounts and the longest money name', async ({ page, request, tag }) => {
  await everything(request, tag);
  for (const money of ['real', 'bonus', 'hypothetical']) await request.post('/api/money', { data: { money, direction: 'in', amount: 1234567.89, book: tag, date: DAY, note: '' } });
  const { settings } = await (await request.get('/api/units')).json();
  await request.put('/api/settings', { data: { hypoWallet: true } });
  try {
    await page.goto('/analytics');
    await (await viewMenu(page)).getByRole('radio', { name: 'Hypothetical H$' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('bankroll')).toContainText('1.2');
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      expect((await page.locator('header').boundingBox())!.height, String(width)).toBeLessThanOrEqual(95);
      expect(await misfits(page), String(width)).toEqual([]);
    }
  } finally {
    await request.put('/api/settings', { data: { hypoWallet: settings?.hypoWallet ?? false } });
  }
});
