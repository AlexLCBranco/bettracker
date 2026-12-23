// BT-182: Save, "Save and add another" and Cancel are always on screen in the bet form and the dutch form.
import type { Locator } from '@playwright/test';
import { createBet, expect, test } from './helpers';

/** Every button of the form's bar is inside the window, whole, with nothing over it: as it opened and scrolled to its end. */
async function always(form: Locator, buttons: string[]) {
  for (const end of [false, true]) {
    await form.evaluate((f, down) => f.parentElement!.scrollTo(0, down ? f.parentElement!.scrollHeight : 0), end);
    for (const name of buttons) {
      const seen = await form.getByRole('button', { name, exact: true }).evaluate((b) => {
        const r = b.getBoundingClientRect();
        const spots = [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4]] as const;
        return r.top >= 0 && r.bottom <= window.innerHeight && spots.every(([x, y]) => b.contains(document.elementFromPoint(x, y)));
      });
      expect(seen, `${name}, ${end ? 'at the end' : 'as opened'}`).toBe(true);
    }
  }
  // nothing of the fields shows under the bar
  await form.evaluate((f) => f.parentElement!.scrollTo(0, 0));
  const bar = (await form.getByTestId('form-bar').boundingBox())!;
  const { height, tall } = await form.evaluate((f) => ({ height: window.innerHeight, tall: f.scrollHeight > window.innerHeight }));
  if (tall) expect(Math.round(bar.y + bar.height)).toBe(height);
}

for (const [width, height] of [[1900, 870], [1280, 600]] as const)
  test(`the buttons are on screen at ${width}x${height}: the full form, a rollover leg, a dutch`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height });
    const rid = `ro-${tag}`;
    await createBet(request, { betText: `${tag} banked`, odds: 1.4, result: 'won', banked: true, rolloverId: rid });
    const d = `du-${tag}`;
    for (const n of ['A', 'B', 'C']) await createBet(request, { betText: '', dutchId: d, odds: 3, legs: [{ selection: `${tag} ${n}`, game: 'Suns vs Lakers' }] });

    await page.goto('/?tab=all');
    await page.getByRole('button', { name: 'Full form' }).click();
    const form = page.getByRole('dialog', { name: 'New bet' });
    await always(form, ['Save', 'Save and add another', 'Cancel']);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-182-${height}.png` });
    // what Save answers is read without scrolling too
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(form.getByRole('alert')).toBeInViewport({ ratio: 1 });
    // Tab never leaves a field under the bar
    await form.getByLabel('Pre note').focus();
    const under = await form.evaluate((f) => document.activeElement!.getBoundingClientRect().top < f.querySelector('[data-testid=form-bar]')!.getBoundingClientRect().top);
    expect(under).toBe(true);
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);

    await page.goto(`/?tab=banked&sel=${encodeURIComponent(`rollover:${rid}`)}&leg=1.5`);
    const leg = page.getByRole('dialog', { name: 'Add rollover leg' });
    await always(leg, ['Save', 'Cancel']);
    await page.keyboard.press('Escape');

    await page.goto('/?tab=all');
    await page.getByLabel('Search bets').fill(tag);
    const row = page.locator(`[data-testid=dutch-row][data-dutch-id="${d}"]`);
    await row.hover();
    await row.getByRole('button', { name: 'Edit dutch' }).click();
    const dutch = page.getByRole('dialog', { name: 'Edit dutch' });
    await always(dutch, ['Save changes', 'Cancel']);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-182d-${height}.png` });
  });
