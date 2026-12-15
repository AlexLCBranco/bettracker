// BT-111: pictures in a bet's descriptions, on a throwaway bet: pasted into Pre, shown as a thumbnail when the
// description is opened again, full size on a click (shrunk to 1600 px), removed and put back by undo; the Bets page
// asks for no picture until a description with pictures is opened.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { createBet, expect, saved, test } from './helpers';

/** Pastes a W×H PNG drawn in the page into the element, as Ctrl+V with a screenshot on the clipboard does. */
async function pastePicture(target: Locator, width: number, height: number) {
  await target.evaluate(
    async (el, [w, h]) => {
      const c = document.createElement('canvas');
      c.width = w!;
      c.height = h!;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, 0, w!, h!);
      ctx.fillStyle = '#fff';
      ctx.fillRect(w! / 4, h! / 4, w! / 2, h! / 2);
      const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'screenshot.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    },
    [width, height],
  );
}

async function deletePictures(request: APIRequestContext, betId: string) {
  const res = await request.get(`/api/pictures?bet=${betId}`);
  for (const p of (await res.json()) as { id: string }[]) await request.delete(`/api/pictures/${p.id}`);
}

const pictureRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.includes('/api/pictures')) seen.push(r.url());
  });
  return seen;
};

test('BT-111: paste a picture into Pre, save, reopen: thumbnail there, a click opens it; × and undo', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} scottie 6 ast`, legs: [{ selection: `${tag} scottie 6 ast`, odds: 2 }] });
  try {
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    const row = page.locator(`[data-bet-id="${b.id}"]`);
    const mark = row.getByTestId('desc-mark');
    const desc = page.locator(`[data-desc-for="bet:${b.id}"]`);
    await expect(mark).not.toHaveAttribute('data-pictures');

    await mark.click();
    await expect(desc).toBeVisible();
    await pastePicture(desc.getByLabel('Pre note'), 2400, 1200);
    await expect(desc.getByTestId('picture-thumb')).toHaveCount(1);
    await expect(page.getByRole('status')).toContainText('Picture added');
    await expect(mark).toHaveAttribute('data-pictures', '1');
    await expect(mark).toHaveAttribute('data-filled', 'pre');
    await expect(mark.getByTestId('desc-pictures')).toBeVisible();
    // a click away closes it
    await page.getByTestId('stats').click({ position: { x: 4, y: 4 } });
    await expect(desc).toHaveCount(0);
    await saved(page);

    // after a reload: the mark says so, and the picture is there when the description opens again
    await page.reload();
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(mark).toHaveAttribute('data-pictures', '1');
    await mark.click();
    await expect(desc).toHaveAttribute('data-slot', 'pre');
    const thumb = desc.getByTestId('picture-thumb');
    await expect(thumb).toHaveCount(1);
    await thumb.getByRole('button', { name: /Open Pre picture 1/ }).click();
    const viewer = page.getByTestId('picture-viewer');
    await expect(viewer).toBeVisible();
    // shrunk before saving: longest side 1600, ratio kept
    await expect.poll(() => viewer.locator('img').evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1600, 800]);
    // Esc closes the picture only; the notes stay open
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(desc).toBeVisible();

    // × removes it; Undo puts it back
    await thumb.hover();
    await thumb.getByTestId('picture-remove').click();
    await expect(desc.getByTestId('picture-thumb')).toHaveCount(0);
    await expect(mark).not.toHaveAttribute('data-pictures');
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(mark).toHaveAttribute('data-pictures', '1');
    await saved(page);
    const left = await (await request.get(`/api/pictures?bet=${b.id}`)).json();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ slot: 'pre', width: 1600, height: 800 });
  } finally {
    await deletePictures(request, b.id);
  }
});

test('BT-111: the Bets page makes no picture request until a description with pictures is opened', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} barnes`, legs: [{ selection: `${tag} barnes`, odds: 2 }] });
  const plain = await createBet(request, { betText: `${tag} plain`, preAnalysis: 'text only', legs: [{ selection: `${tag} plain`, odds: 2 }] });
  try {
    const shot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect((await request.post('/api/pictures', { data: { betId: b.id, slot: 'post', data: shot, width: 1, height: 1 } })).status()).toBe(201);
    const seen = pictureRequests(page);
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    const mark = (id: string) => page.locator(`[data-bet-id="${id}"]`).getByTestId('desc-mark');
    await expect(mark(b.id)).toHaveAttribute('data-pictures', '1');
    // a description without pictures asks for none either
    await mark(plain.id).click();
    await expect(page.locator(`[data-desc-for="bet:${plain.id}"]`)).toBeVisible();
    await page.waitForTimeout(300);
    expect(seen).toEqual([]);
    await mark(plain.id).click();
    await expect(page.locator(`[data-desc-for="bet:${plain.id}"]`)).toHaveCount(0);
    await mark(b.id).click();
    const desc = page.locator(`[data-desc-for="bet:${b.id}"]`);
    await expect(desc).toHaveAttribute('data-slot', 'post');
    await expect(desc.getByTestId('picture-thumb')).toHaveCount(1);
    expect(seen.length).toBeGreaterThan(0);
  } finally {
    await deletePictures(request, b.id);
  }
});

test('BT-111: the bet form takes a dropped picture and saves it with the bet', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} form`, legs: [{ selection: `${tag} form`, odds: 2 }] });
  try {
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    const row = page.locator(`[data-bet-id="${b.id}"]`);
    await row.hover();
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Edit bet' });
    await pastePicture(form.getByLabel('Live note'), 300, 200);
    await expect(form.getByTestId('picture-thumb')).toHaveCount(1);
    // not saved until Save
    expect(await (await request.get(`/api/pictures?bet=${b.id}`)).json()).toEqual([]);
    await form.getByRole('button', { name: 'Save changes' }).click();
    await expect(form).toHaveCount(0);
    await saved(page);
    await expect(row.getByTestId('desc-mark')).toHaveAttribute('data-pictures', '1');
    const list = await (await request.get(`/api/pictures?bet=${b.id}`)).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ slot: 'live', width: 300, height: 200 });
  } finally {
    await deletePictures(request, b.id);
  }
});
