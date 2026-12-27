// BT-122: "Copy picture" on the Betting tool (Dutch and Target odds) puts the filled-in selections and the results
// side on the clipboard as one PNG. BT-258: one column, at most 800 px wide, each selection once. The picture is drawn off screen and removed; a MutationObserver keeps what it held.
import { betsTagged, expect, test } from './helpers';
import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __pictures: { text: string; controls: number; selections: number; tables: string[]; smallest: number; cut: number }[];
  }
}

/** Records every picture drawn for a copy: its text, how many buttons / boxes / dropdowns it has, its selections. */
const watchPictures = (page: Page) =>
  page.addInitScript(() => {
    window.__pictures = [];
    new MutationObserver(() => {
      for (const el of document.querySelectorAll<HTMLElement>('[data-testid="tool-picture"]')) {
        if (el.dataset.seen) continue;
        el.dataset.seen = '1';
        window.__pictures.push({
          text: el.textContent ?? '',
          controls: el.querySelectorAll('button, input, select').length,
          selections: el.querySelectorAll('[data-testid="picture-selection"]').length,
          smallest: Math.min(...[...el.querySelectorAll('*')].filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((x) => parseFloat(getComputedStyle(x).fontSize))),
          cut: [el, ...el.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0).length,
          tables: [...el.querySelectorAll('table')].map((t) => t.getAttribute('aria-label') ?? ''),
        });
      }
    }).observe(document, { childList: true, subtree: true });
  });

const clipboardPng = (page: Page) =>
  page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const blob = await items[0]!.getType('image/png');
    const bmp = await createImageBitmap(blob);
    return { items: items.length, types: [...items[0]!.types], width: bmp.width, height: bmp.height };
  });

test('BT-122: Copy picture holds the selections and the results, greyed with nothing filled, works in Target odds', async ({ page, request, tag, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await watchPictures(page);
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  const button = page.getByTestId('copy-picture');
  await expect(button).toHaveText('Copy picture');
  // nothing filled in: greyed, with the reason on hover
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('title', /Nothing to copy yet/);

  await page.getByLabel('Total stake').fill('100');
  await page.getByLabel('Selection 1 name').fill(`${tag} Home`);
  await page.getByLabel('Selection 1 odds').fill('+200'); // = 3.00
  await page.getByLabel('Selection 2 name').fill(`${tag} Away`);
  await page.getByLabel('Selection 2 odds').fill('1.8');
  await expect(button).toBeEnabled();
  const returns = (await page.getByTestId('dutch-return-value').textContent())!;
  const profit = (await page.getByTestId('dutch-profit-value').textContent())!;
  const odds = (await page.getByTestId('dutch-odds-value').textContent())!;

  await button.click();
  await expect(page.getByText('Copied. Paste it anywhere.')).toBeVisible();
  const png = await clipboardPng(page);
  expect(png.items).toBe(1);
  expect(png.types).toContain('image/png');
  expect(png.width).toBeGreaterThan(700);
  expect(png.width).toBeLessThanOrEqual(800);
  expect(png.height).toBeLessThan(400); // no empty band
  const [dutchPic] = await page.evaluate(() => window.__pictures);
  expect(dutchPic!.selections).toBe(2); // the empty third row is left out
  expect(dutchPic!.controls).toBe(0);
  expect(dutchPic!.smallest).toBeGreaterThanOrEqual(14);
  expect(dutchPic!.cut).toBe(0);
  for (const s of [`${tag} Home`, `${tag} Away`]) expect(dutchPic!.text.split(s)).toHaveLength(2);
  expect(dutchPic!.text).not.toContain('Lower odds get more');
  for (const s of [`${tag} Home`, '3.00', `${tag} Away`, '1.80', 'Total stake', returns, profit, odds, 'Every selection returns', 'Profit if 1 wins', 'Combined odds', 'If this many win'])
    expect(dutchPic!.text).toContain(s);
  expect(dutchPic!.tables).toEqual(['Stake per selection', 'If this many win']);
  expect(dutchPic!.text).not.toContain('Selection 3');
  // nothing drawn off screen is left in the page
  await expect(page.getByTestId('tool-picture')).toHaveCount(0);

  // Target odds: the split left empty is the one solved
  await page.getByRole('button', { name: 'Target odds' }).click();
  await page.getByLabel('Target combined odds').fill('1.5');
  await page.getByLabel('Selection 2 odds').fill('');
  await expect(page.getByTestId('target-needed-value')).toBeVisible();
  const needed = (await page.getByTestId('target-needed-value').textContent())!.split(' ')[0]!;
  await button.click();
  await expect(page.getByText('Copied. Paste it anywhere.').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__pictures.length)).toBe(2);
  const targetPic = (await page.evaluate(() => window.__pictures))[1]!;
  expect(targetPic.selections).toBe(2);
  expect(targetPic.controls).toBe(0);
  for (const s of ['Target odds 1.50', `${tag} Home`, `${tag} Away`, 'needed', needed, 'Missing split needs', 'Every split returns']) expect(targetPic.text).toContain(s);
  expect(targetPic.tables).toEqual(['Stake per selection']);
  // the first copy's notice can still be up while this picture is being written: a read then is refused ("Clipboard data has changed")
  await expect(async () => expect((await clipboardPng(page)).types).toContain('image/png')).toPass({ timeout: 10_000 });

  // nothing is logged or saved
  expect(await betsTagged(request, tag)).toHaveLength(0);
});
