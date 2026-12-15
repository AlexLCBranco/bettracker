// BT-80: the whole app is served under /bets. Full URLs on purpose: the fixtures would add the prefix by themselves.
import { expect, test } from './helpers';

test('BT-80: / lands on /bets, and the app there loads nothing that fails', async ({ page, baseURL }) => {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  const outside: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin === baseURL && u.pathname !== '/' && u.pathname !== '/bets' && !u.pathname.startsWith('/bets/')) outside.push(u.pathname);
  });
  await page.goto(`${baseURL}/`);
  await expect(page).toHaveURL(`${baseURL}/bets`);
  await expect(page.getByTestId('stats')).toBeVisible();
  await expect(page.getByTestId('site-version')).toBeVisible();
  // a link and a client-side move keep the prefix
  await page.getByRole('navigation').getByRole('link', { name: 'Analytics', exact: true }).click();
  await expect(page).toHaveURL(`${baseURL}/bets/analytics`);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Bets', exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(failed).toEqual([]);
  expect(outside).toEqual([]);
});

test('BT-80: without the cookie the API answers 401 and a page goes to the login, then back where it was', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const api = await ctx.request.get(`${baseURL}/bets/api/bets`);
  expect(api.status()).toBe(401);
  // the version stays readable without the password, under the new path only
  const v = await ctx.request.get(`${baseURL}/bets/version.json`);
  expect(v.status()).toBe(200);
  expect(v.headers()['cache-control']).toContain('no-store');
  expect((await ctx.request.get(`${baseURL}/version.json`)).status()).toBe(404);

  const page = await ctx.newPage();
  await page.goto(`${baseURL}/bets/pp`);
  await expect(page).toHaveURL(`${baseURL}/bets/login?next=%2Fpp`);
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(`${baseURL}/bets/pp`);
  await expect(page.getByRole('link', { name: 'Bets', exact: true })).toBeVisible();
  const cookie = (await ctx.cookies()).find((c) => c.name === 'bt_session');
  expect(cookie?.path).toBe('/bets');
  expect((await ctx.request.get(`${baseURL}/bets/api/bets`)).status()).toBe(200);
  // logging out clears it
  expect((await ctx.request.delete(`${baseURL}/bets/api/login`)).status()).toBe(200);
  expect((await ctx.request.get(`${baseURL}/bets/api/bets`)).status()).toBe(401);
  await ctx.close();
});

test('the Bets page itself (/bets, no slash, with or without a query) asks for the password before sending anything', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  for (const path of ['/bets', '/bets/', '/bets?tab=today']) {
    const r = await ctx.request.get(`${baseURL}${path}`, { maxRedirects: 0 });
    expect([307, 308], path).toContain(r.status());
    const to = new URL(r.headers()['location']!, baseURL);
    // /bets/ first goes to /bets (Next drops the slash), which then goes to the login
    if (to.pathname === '/bets') expect((await ctx.request.get(to.href, { maxRedirects: 0 })).headers()['location'], path).toMatch(/\/bets\/login/);
    else expect(to.pathname, path).toBe('/bets/login');
  }
  await ctx.close();
});
