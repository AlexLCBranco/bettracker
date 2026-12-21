// BT-82: the betkit (/bets/betkit/): the bet cards' drawing, published for the gauntlet whiteboard. A page that is not
// bettracker loads it the way the whiteboard does (manifest, its own React handed over, the day's answer from BT-81)
// and what it draws is compared, element by element, with what "Copy cards" draws for the same day.
import { build } from 'esbuild';
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DAY = '2000-01-05';
const HOST = '/bets/betkit-host-test';

/** A sheet of cards as plain data: every element's text, place and look. Runs in the page. */
function snapshot(sheet: Element) {
  const PROPS = [
    'display', 'color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-width', 'border-right-width', 'border-bottom-width',
    'border-left-width', 'border-top-style', 'border-left-style', 'border-top-left-radius', 'border-bottom-right-radius', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
    'word-spacing', 'text-transform', 'text-align', 'text-indent', 'text-decoration-line', 'white-space', 'overflow-wrap', 'font-variant-numeric', 'padding-top', 'padding-right', 'padding-bottom',
    'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'row-gap', 'column-gap', 'align-items', 'justify-content', 'flex-wrap', 'flex-shrink', 'box-sizing', 'list-style-type',
    'grid-template-columns',
  ];
  // a colour as the pixel it paints (the app's build writes lab(), the kit's oklch(): the same colours)
  const ctx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  const painted = (colour: string) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].join(',');
  };
  const origin = sheet.getBoundingClientRect();
  const round = (n: number) => Math.round(n * 100) / 100;
  return [sheet, ...sheet.querySelectorAll('*')].map((el) => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      tag: el.tagName,
      testid: el.getAttribute('data-testid'),
      text: [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''),
      box: [round(box.left - origin.left), round(box.top - origin.top), round(box.width), round(box.height)],
      style: Object.fromEntries(PROPS.map((p) => [p, p.endsWith('color') ? painted(style.getPropertyValue(p)) : style.getPropertyValue(p)])),
    };
  });
}

/** One font on both pages (bettracker has Geist, another page may not), so every box can be compared to the pixel. */
const ONE_FONT = '* { font-family: Arial, sans-serif !important; }';

/** The page's own styles: everything a whiteboard could throw at the cards. */
const HOSTILE = `
  html { font-size: 21px; }
  body { margin: 40px; font: italic 700 22px/2.4 Georgia, serif; color: rgb(255, 0, 0); background: #fff; letter-spacing: 3px; word-spacing: 9px; text-transform: uppercase; text-align: right; text-indent: 30px; white-space: nowrap; }
  * { box-sizing: content-box; }
  div { margin: 7px; padding: 5px; }
  span { color: rgb(0, 0, 255); font-size: 30px; text-decoration: underline; background: rgb(0, 255, 0); }
  ul { padding-left: 40px; margin: 16px 0; list-style: square; border: 4px dashed rgb(0, 0, 255); }
  li { font-weight: 900; margin: 9px; }
`;

/** A page that is not bettracker, with its own React, loading the kit as gauntlet does its kits. */
async function hostPage(page: Page, look?: 'cards') {
  const script = `
    import * as react from 'react';
    import * as reactDom from 'react-dom';
    import * as jsxRuntime from 'react/jsx-runtime';
    import { createRoot } from 'react-dom/client';
    const manifest = await (await fetch('/bets/betkit/manifest.json', { cache: 'no-cache' })).json();
    globalThis.__betkitHost = { react, reactDom, jsxRuntime, api: manifest.api };
    const kit = await import(manifest.js);
    await new Promise((done) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = manifest.css;
      link.onload = link.onerror = done;
      document.head.prepend(link);
    });
    const day = await (await fetch(kit.dayCardsUrl(new URLSearchParams(location.search).get('date'), false, 'both'))).json();
    reactDom.flushSync(() => createRoot(document.getElementById('root')).render(jsxRuntime.jsx(kit.BetCards, { day${look ? `, look: '${look}'` : ''} })));
    window.__betkit = { api: kit.BETKIT_API, version: manifest.version, cards: day.cards.length, stamp: day.stamp };
  `;
  const out = await build({ stdin: { contents: script, resolveDir: process.cwd(), loader: 'js' }, bundle: true, format: 'esm', target: 'es2022', write: false, minify: true, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' });
  await page.route(`**${HOST}.js`, (r) => r.fulfill({ contentType: 'text/javascript', body: out.outputFiles[0]!.text }));
  await page.route(`**${HOST}?*`, (r) =>
    r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${HOSTILE}</style><style>${ONE_FONT}</style></head><body><p id="mine">the page's own text</p><div id="root"></div><script type="module" src="${HOST}.js"></script></body></html>` }),
  );
}

test('BT-82: the manifest and the kit files answer without the cookie; the bets do not', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const res = await ctx.request.get(`${baseURL}/bets/betkit/manifest.json`);
  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toBe('no-cache');
  const manifest = await res.json();
  expect(manifest).toMatchObject({ api: 1, js: expect.stringMatching(/^\/bets\/betkit\/betkit-\w+\.js$/), css: expect.stringMatching(/^\/bets\/betkit\/betkit-\w+\.css$/) });
  const version = await (await ctx.request.get(`${baseURL}/bets/version.json`)).json();
  expect(manifest.version).toBe(version.version);
  const js = await ctx.request.get(`${baseURL}${manifest.js}`);
  expect(js.status()).toBe(200);
  expect(js.headers()['content-type']).toContain('javascript');
  expect(await js.text()).toContain('__betkitHost');
  const css = await ctx.request.get(`${baseURL}${manifest.css}`);
  expect(css.status()).toBe(200);
  expect(css.headers()['content-type']).toContain('text/css');
  // the cards' data stays behind the password
  expect((await ctx.request.get(`${baseURL}/bets/api/cards?date=${DAY}`)).status()).toBe(401);
  await ctx.close();
});

test("BT-82: bettracker's own pages do not load the kit", async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  for (const path of ['/', '/analytics', '/pp']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  expect(asked.length).toBeGreaterThan(5);
  expect(asked.filter((p) => p.includes('betkit'))).toEqual([]);
});

test('BT-82: the kit, on a page that is not bettracker, draws the day exactly as "Copy cards" does', async ({ page, request, tag, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const day = { placedDate: DAY, gameDate: DAY };
  await createBet(request, { ...day, betText: `${tag} solo won`, result: 'won', odds: 1.85, stake: 120, label: `${tag} read`, noBrainer: true, legs: [{ sport: 'Basketball', game: `${tag} Nuggets vs ${tag} Lakers`, selection: `${tag} solo won`, actual: '13' }] });
  await createBet(request, {
    ...day,
    type: 'combination',
    betText: `${tag} combo`,
    odds: 3.4,
    legs: [
      { sport: 'Basketball', game: `${tag} Celtics vs ${tag} Knicks`, selection: `${tag} leg one`, odds: 1.8, result: 'won', actual: '27' },
      { sport: 'Football', game: `${tag} Flamengo vs ${tag} Palmeiras`, selection: `${tag} leg two`, odds: 1.9 },
    ],
  });
  await createBet(request, { ...day, dutchId: `${tag}-d`, betText: `${tag} split one`, odds: 3, stake: 40, result: 'won' });
  await createBet(request, { ...day, dutchId: `${tag}-d`, betText: `${tag} split two`, odds: 4, stake: 30, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} bonus lost`, money: 'bonus', result: 'lost', stake: 25 });
  await createBet(request, { ...day, betText: `${tag} hypo cashed`, money: 'hypothetical', result: 'cash-out', cashout: 14, stake: 10 });
  await createBet(request, { ...day, betText: `${tag} half`, result: 'half-won' });

  // what "Copy cards" draws, caught while it is drawn off screen
  // every money shown (the Bets page shows Real alone until told otherwise)
  await page.addInitScript(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/');
  await page.addStyleTag({ content: ONE_FONT });
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);
  await page.evaluate(`
    window.__copied = null;
    const snapshot = ${snapshot.toString()};
    new MutationObserver(() => {
      const sheet = document.querySelector('[data-testid="card-sheet"]');
      if (sheet && !window.__copied) window.__copied = snapshot(sheet);
    }).observe(document.body, { childList: true, subtree: true });
  `);
  await page.locator(`[data-testid="day-header"][data-date="${DAY}"]`).getByTestId('copy-cards').click();
  await expect(page.getByText('Copied 6 cards')).toBeVisible();
  const copied = (await page.evaluate('window.__copied')) as ReturnType<typeof snapshot>;
  expect(copied.filter((e) => e.testid === 'bet-card')).toHaveLength(6);

  // the kit, on a page with its own React and its own (hostile) styles
  const other = await context.newPage();
  await hostPage(other, 'cards');
  const errors: string[] = [];
  other.on('pageerror', (e) => errors.push(e.message));
  await other.goto(`${HOST}?date=${DAY}`);
  await expect.poll(() => other.evaluate('window.__betkit?.cards')).toBe(6);
  const drawn = (await other.evaluate(`(${snapshot.toString()})(document.querySelector('[data-testid="card-sheet"]'))`)) as ReturnType<typeof snapshot>;
  expect(errors).toEqual([]);

  // same texts, pills, colours, sizes and places, element by element
  expect(drawn.map((e) => e.text)).toEqual(copied.map((e) => e.text));
  // a colour may differ by 1 in 255 on one channel: the app's build rewrites oklch() as lab(), which rounds apart
  const same = (prop: string, a: string, b: string) => (prop.endsWith('color') ? a.split(',').every((n, i) => Math.abs(Number(n) - Number(b.split(',')[i])) <= 1) : a === b);
  const differs = drawn.flatMap((e, i) => [
    ...(String(e.box) === String(copied[i]!.box) ? [] : [`${i} ${e.tag} "${e.text}" box: ${e.box} / ${copied[i]!.box}`]),
    ...Object.keys(e.style).filter((k) => !same(k, e.style[k]!, copied[i]!.style[k]!)).map((k) => `${i} ${e.tag} "${e.text}" ${k}: ${e.style[k]} / ${copied[i]!.style[k]}`),
  ]);
  expect(differs).toEqual([]);
  // and it is the real thing: a won pill is green on a dark card, 280px wide
  const pill = drawn.find((e) => e.text === 'Won')!;
  const [r, g, b] = pill.style.color!.split(',').map(Number) as [number, number, number];
  expect(g).toBeGreaterThan(r + 50);
  expect(g).toBeGreaterThan(b + 20);
  expect(drawn.find((e) => e.testid === 'bet-card')!.box[2]).toBe(280);

  // the kit's stylesheet did not restyle the page around the cards
  const mine = await other.evaluate(() => {
    const s = getComputedStyle(document.getElementById('mine')!);
    return [s.fontSize, s.fontStyle, s.color, s.textTransform, s.letterSpacing, s.boxSizing, getComputedStyle(document.documentElement).fontSize];
  });
  expect(mine).toEqual(['22px', 'italic', 'rgb(255, 0, 0)', 'uppercase', '3px', 'content-box', '21px']);
  await other.close();
});

test('BT-144: the whiteboard gets the day as rows of one height, their columns in line, each saying LIVE or PRE', async ({ page, request, tag }) => {
  const day = { placedDate: DAY, gameDate: DAY };
  const legs = (game: string, selection: string) => [{ sport: 'Basketball', game, selection }];
  const long = `${tag} ${'a long pick that keeps going '.repeat(9)}end`;
  await createBet(request, { ...day, betText: `${tag} solo`, situation: 'live', result: 'won', label: `${tag} read`, noBrainer: true, legs: legs('Nuggets vs Lakers', `${tag} solo`) });
  await createBet(request, { ...day, betText: `${tag} cashed`, result: 'cash-out', cashout: 850, stake: 1000, wouldHave: 'lost', legs: legs('Suns vs Grizzlies', `${tag} cashed`) });
  await createBet(request, { ...day, betText: long, legs: legs('Heat vs Magic', long) });
  await createBet(request, { ...day, dutchId: `${tag}-d`, betText: `${tag} split one`, odds: 3, stake: 40, result: 'won', legs: legs('Celtics vs Knicks', `${tag} split one`) });
  await createBet(request, { ...day, dutchId: `${tag}-d`, betText: `${tag} split two`, odds: 4, stake: 30, result: 'lost', legs: legs('Celtics vs Knicks', `${tag} split two`) });
  await createBet(request, { ...day, rolloverId: `${tag}-r`, betText: `${tag} first`, odds: 1.5, stake: 50, result: 'won', banked: true, legs: legs('Blazers vs Kings', `${tag} first`) });
  await createBet(request, { ...day, rolloverId: `${tag}-r`, betText: `${tag} second`, odds: 1.4, stake: 75, situation: 'live', legs: legs('Suns vs Grizzlies', `${tag} second`) });

  await hostPage(page);
  await page.goto(`${HOST}?date=${DAY}`);
  await expect(page.getByTestId('bet-rows')).toBeVisible();
  await expect(page.getByTestId('bet-card')).toHaveCount(0);
  const rows = await page.getByTestId('bet-row').evaluateAll((els) =>
    els.map((el) => {
      const cells = [...el.querySelectorAll<HTMLElement>('[data-col]')];
      return {
        kind: el.getAttribute('data-kind'),
        text: el.textContent!,
        height: Math.round(el.getBoundingClientRect().height * 100) / 100,
        tags: [...el.querySelectorAll('[data-testid="live-tag"], [data-testid="pre-tag"]')].map((t) => t.textContent),
        // the bet's own cell is indented on a piece: its column starts where the row's others say
        cols: cells.filter((c) => c.dataset.col !== 'bet').map((c) => [c.dataset.col, Math.round(c.getBoundingClientRect().left), Math.round(c.getBoundingClientRect().right)].join(' ')),
        cut: [el, ...el.querySelectorAll('*')].some((e) => getComputedStyle(e).textOverflow !== 'clip' || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')),
        spills: cells.some((c) => [...c.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > c.getBoundingClientRect().right + 0.5)),
      };
    }),
  );
  expect(rows.map((r) => r.kind).sort()).toEqual(['bet', 'bet', 'bet', 'dutch', 'piece', 'piece', 'piece', 'piece', 'rollover']);
  // only the long bet's row is taller
  expect(rows.filter((r) => r.height !== 44).map((r) => r.text.includes('keeps going'))).toEqual([true]);
  expect(rows.find((r) => r.text.includes('keeps going'))!.height).toBeGreaterThan(44);
  expect(new Set(rows.map((r) => String(r.cols))).size).toBe(1);
  expect(rows.filter((r) => r.cut || r.spills).map((r) => r.text)).toEqual([]);
  // LIVE or PRE on every row; a rollover with both has both
  expect(rows.map((r) => r.tags.join('+')).sort()).toEqual(['LIVE', 'LIVE', 'PRE', 'PRE', 'PRE', 'PRE', 'PRE', 'PRE', 'PRE+LIVE'].sort());
  const row = (text: string) => page.getByTestId('bet-row').filter({ hasText: text });
  await expect(row(`${tag} cashed`).locator('[data-col="result"]')).toHaveText('Cashed out R$ 850,00-R$ 150,00 · woulda lost');
  await expect(page.locator('[data-testid="bet-row"][data-kind="piece"]').filter({ hasText: `${tag} second` }).locator('[data-col="game"]')).toHaveText('Suns @ Grizzlies');
  await expect(page.locator('[data-testid="bet-row"][data-kind="rollover"]').getByTestId('card-tag')).toHaveText('Rollover');
  const live = await page.getByTestId('live-tag').first().evaluate((e) => getComputedStyle(e).width);
  expect(live).toBe('32px');
});
