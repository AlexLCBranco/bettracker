import { expect, test as setup } from '@playwright/test';
import { under } from './base';
import { STATE } from './global-teardown';

setup('log in', async ({ page }) => {
  const password = process.env.E2E_PASSWORD;
  if (!password) throw new Error('E2E_PASSWORD is not set (the live site password)');
  await page.goto(under('/'));
  await expect(page).toHaveURL(/\/bets\/login/);
  // "/" can come from the prerender cache and only then move to /login on the client: wait until the login page has
  // loaded, or the click lands before its script and the browser submits the form itself (no login)
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  // 15 s, not the default 5: right after a deploy the live site's first login wakes the server and the database
  await expect(page.getByRole('link', { name: 'Bets', exact: true })).toBeVisible({ timeout: 15_000 });
  await page.context().storageState({ path: STATE });
});
