// BT-83: a browser on the old address (bettracker-mocha.vercel.app) goes on to the same place under
// gauntlet-home.vercel.app/bets; through gauntlet's address nothing redirects or loops.
//
// Both real hostnames are routed to this local build, the way Vercel serves it: the old address is the app itself, and
// gauntlet's rewrite fetches /bets/* from it behind the scenes. So the origins are the browser's own. The login cookie
// of the local run is sent along, as a logged-in browser would. Local only: the live sites are not asked.
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './helpers';

const OLD = 'https://bettracker-mocha.vercel.app';
const NEW = 'https://gauntlet-home.vercel.app';

test.beforeEach(() => test.skip(!!process.env.E2E_BASE_URL, 'local only: both hostnames are routed to the local build'));
// a file still being fetched when a test ends is not a failure
test.afterEach(({ context }) => context.unrouteAll({ behavior: 'ignoreErrors' }));

async function serveBoth(ctx: BrowserContext, local: string) {
  const cookie = (await ctx.cookies(`${local}/bets`)).map((c) => `${c.name}=${c.value}`).join('; ');
  await ctx.route(/^https:\/\/(bettracker-mocha|gauntlet-home)\.vercel\.app\//, async (route) => {
    const u = new URL(route.request().url());
    if (u.origin === NEW && u.pathname !== '/bets' && !u.pathname.startsWith('/bets/')) {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>gauntlet</title><p>whiteboard</p>' });
    }
    const res = await route.fetch({ url: `${local}${u.pathname}${u.search}`, maxRedirects: 0, headers: { ...route.request().headers(), cookie } });
    // A redirect the server answers with (the login, / → /bets) stays on the host that was asked. The browser's own
    // follow-up of a 3xx is not routed here (it would reach the real site), so the page is sent on by a script.
    const to = res.headers().location;
    if (res.status() >= 300 && res.status() < 400 && to) {
      const target = to.startsWith(local) ? `${u.origin}${to.slice(local.length)}` : new URL(to, u.origin).href;
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(target)})</script>` });
    }
    return route.fulfill({ response: res });
  });
}

/** Every address the page itself was at, in order. */
function navigations(page: Page): string[] {
  const urls: string[] = [];
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame() && f.url() !== urls.at(-1)) urls.push(f.url());
  });
  return urls;
}

for (const path of ['/bets', '/bets?tab=settle', '/bets/pp', '/bets/bankroll', '/bets/analytics?x=1#here']) {
  test(`BT-83: the old address ${path} lands on the same place under the new address`, async ({ context, baseURL }) => {
    await serveBoth(context, baseURL!);
    const page = await context.newPage();
    await page.goto(`${OLD}${path}`);
    await expect(page).toHaveURL(`${NEW}${path}`);
    await expect(page.getByTestId('site-version')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Bets', exact: true })).toBeVisible();
  });
}

test('BT-83: the bare old address lands on the new /bets', async ({ context, baseURL }) => {
  await serveBoth(context, baseURL!);
  const page = await context.newPage();
  await page.goto(`${OLD}/`);
  await expect(page).toHaveURL(`${NEW}/bets`);
  await expect(page.getByTestId('site-version')).toBeVisible();
});

test('BT-83: not logged in, the old address ends on the new login and comes back to the page asked for', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  await serveBoth(ctx, baseURL!);
  const page = await ctx.newPage();
  await page.goto(`${OLD}/bets/pp`);
  await expect(page).toHaveURL(`${NEW}/bets/login?next=%2Fpp`);
  await expect(page.getByLabel('Password')).toBeVisible();
  await ctx.unrouteAll({ behavior: 'ignoreErrors' });
  await ctx.close();
});

test('BT-83: through the new address nothing redirects or loops, and the browser never asks the old one', async ({ context, baseURL }) => {
  await serveBoth(context, baseURL!);
  const page = await context.newPage();
  const urls = navigations(page);
  const old: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(OLD)) old.push(r.url());
  });
  await page.goto(`${NEW}/bets/pp`);
  await expect(page.getByTestId('site-version')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Analytics', exact: true }).click();
  await expect(page).toHaveURL(`${NEW}/bets/analytics`);
  await page.reload();
  await expect(page.getByTestId('site-version')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(urls.every((u) => u.startsWith(`${NEW}/bets`)), urls.join('\n')).toBe(true);
  expect(old).toEqual([]);
});

test('BT-83: the server answers the old host with the page itself, never a redirect (what gauntlet fetches)', async ({ request }) => {
  for (const path of ['/login', '/pp', '/version.json', '/betkit/manifest.json']) {
    const res = await request.get(path, { maxRedirects: 0, headers: { host: 'bettracker-mocha.vercel.app', 'x-forwarded-host': 'gauntlet-home.vercel.app' } });
    expect(res.status(), path).toBe(200);
  }
});

test('BT-83: on localhost the app stays where it is', async ({ page, baseURL }) => {
  await page.goto('/pp');
  await expect(page.getByTestId('site-version')).toBeVisible();
  await expect(page).toHaveURL(`${baseURL}/bets/pp`);
});
