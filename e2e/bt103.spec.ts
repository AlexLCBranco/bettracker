// BT-103: in the Betting tool, Enter and the arrow keys move between the Selection and Odds boxes.
import { expect, test } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/betting-tool');
  await page.evaluate(() => localStorage.removeItem('bettracker.dutching'));
  await page.reload();
});

test('BT-103: Enter goes name → odds → next name, and adds a line at the end', async ({ page }) => {
  await page.getByLabel('Selection 1 name').fill('Lakers');
  await page.getByLabel('Selection 1 name').press('Enter');
  await expect(page.getByLabel('Selection 1 odds')).toBeFocused();
  await page.keyboard.type('2.5');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Selection 2 name')).toBeFocused();
  await page.keyboard.type('Celtics');
  await page.keyboard.press('Enter');
  await page.keyboard.type('1.8');
  // the last line: Enter adds a third and lands in its Selection box
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dutch-input-row')).toHaveCount(3);
  await expect(page.getByLabel('Selection 3 name')).toBeFocused();
  // nothing was logged
  await expect(page.getByLabel('Selection 1 name')).toHaveValue('Lakers');
});

test('BT-103: odds only — Enter goes odds → odds → odds', async ({ page }) => {
  await page.getByLabel('Selection 1 odds').click();
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Selection 2 odds')).toBeFocused();
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Selection 3 odds')).toBeFocused();
  await page.keyboard.type('3');
  await expect(page.getByLabel('Selection 3 odds')).toHaveValue('3');
  // three splits at 3.00 dutch to 1.00
  await expect(page.getByTestId('dutch-odds-value')).toContainText('1.00');
});

test('BT-103: arrows move between lines and boxes; ← → edit text until the edge', async ({ page }) => {
  await page.getByLabel('Selection 1 name').fill('ab');
  await page.getByLabel('Selection 2 name').fill('cd');
  await page.getByLabel('Selection 1 odds').fill('2');
  await page.getByLabel('Selection 1 name').click();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByLabel('Selection 2 name')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByLabel('Selection 1 name')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight'); // a|b: the caret moves inside the text
  await page.keyboard.press('ArrowRight'); // ab|
  await expect(page.getByLabel('Selection 1 name')).toBeFocused();
  await page.keyboard.press('ArrowRight'); // at the end: on to the odds box, caret at its start
  await expect(page.getByLabel('Selection 1 odds')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight'); // odds is the last box: stays
  await expect(page.getByLabel('Selection 1 odds')).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // 2| → |2, still in odds
  await expect(page.getByLabel('Selection 1 odds')).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // at the start: back to the name
  await expect(page.getByLabel('Selection 1 name')).toBeFocused();
});
