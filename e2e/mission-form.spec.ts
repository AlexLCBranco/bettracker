// The mission window: what was typed is not lost by a click beside it.
import { expect, test } from './helpers';

test('the mission window keeps what was typed on a click outside, and asks on Esc and Cancel', async ({ page, tag }) => {
  const form = page.getByRole('dialog', { name: 'New mission' });
  const outside = () => page.mouse.click(5, 450);
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  // nothing typed: it just closes
  await outside();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'New mission' }).click();
  await form.getByLabel('What to do').fill(`${tag} mine`);
  await outside();
  await expect(form.getByLabel('What to do')).toHaveValue(`${tag} mine`);

  const asked: string[] = [];
  let answer = false;
  page.on('dialog', (d) => {
    asked.push(d.message());
    void (answer ? d.accept() : d.dismiss());
  });
  await page.keyboard.press('Escape');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form.getByLabel('What to do')).toHaveValue(`${tag} mine`);
  expect(asked).toEqual(['Throw away what you typed?', 'Throw away what you typed?']);
  answer = true;
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeHidden();
});
