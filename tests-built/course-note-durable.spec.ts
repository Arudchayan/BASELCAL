import { expect, test, type Page } from '@playwright/test';

const key = 'basel-notes-v7:data-science';
const otherKey = 'basel-notes-v7:computer-science';
const course = 'M-13358';
const editor = (page: Page) => page.getByRole('textbox', { name: /Personal note for Numerical Methods for Wave Propagation/ });
const stored = (page: Page) => page.evaluate(({ key, course }) => JSON.parse(localStorage.getItem(key) || '{}')[course] || '', { key, course });

async function seed(page: Page, width: number, owner = false) {
  await page.setViewportSize({ width, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(({ key, otherKey, course, owner }) => {
    localStorage.setItem('basel-active-programme-v1', 'data-science');
    localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [course], s2: [], s3: [], s4: [] }));
    localStorage.setItem(key, JSON.stringify({ [course]: 'Original synthetic note' }));
    localStorage.setItem(otherKey, JSON.stringify({ [course]: 'Other programme note' }));
    if (owner) sessionStorage.setItem('basel-ds-unlock-v1', JSON.stringify({ admissionTarget: 12, seedPlan: false }));
  }, { key, otherKey, course, owner });
  await page.reload();
  await expect(editor(page)).toHaveValue('Original synthetic note');
}

for (const width of [390, 1280]) {
  test(`blur, timed autosave, clear and keyboard Save survive immediate reload (${width})`, async ({ page }) => {
    await seed(page, width);
    const note = editor(page);
    await note.fill('Blur committed');
    const receipt = await note.evaluate((el, { key, course }) => {
      el.blur();
      return JSON.parse(localStorage.getItem(key) || '{}')[course];
    }, { key, course });
    expect(receipt).toBe('Blur committed');
    await page.reload();
    await expect(note).toHaveValue('Blur committed');

    await note.fill('Timed committed');
    await page.waitForTimeout(450);
    expect(await stored(page)).toBe('Timed committed');
    await page.reload();
    await expect(note).toHaveValue('Timed committed');

    await note.fill('Keyboard committed');
    await note.press('Control+s');
    expect(await stored(page)).toBe('Keyboard committed');
    await expect(note).toBeFocused();
    await page.reload();
    await expect(note).toHaveValue('Keyboard committed');

    await note.fill('');
    await note.evaluate(el => el.blur());
    expect(await stored(page)).toBe('');
    await page.reload();
    await expect(note).toHaveCount(0);
    expect(await stored(page)).toBe('');
    expect(await page.evaluate(({ otherKey, course }) => JSON.parse(localStorage.getItem(otherKey) || '{}')[course], { otherKey, course })).toBe('Other programme note');
  });

  test(`clean blur never overwrites a newer note saved by another tab (${width})`, async ({ page, context }) => {
    await seed(page, width);
    const other = await context.newPage();
    await other.goto('/');
    await expect(editor(other)).toHaveValue('Original synthetic note');
    await editor(other).fill('Newer synthetic note');
    await editor(other).evaluate(el => el.blur());
    expect(await stored(other)).toBe('Newer synthetic note');
    await expect(editor(page)).toHaveValue('Original synthetic note');
    await editor(page).focus();
    await expect(editor(page)).toBeFocused();
    await editor(page).evaluate(el => el.blur());
    expect(await stored(other)).toBe('Newer synthetic note');
    await editor(page).press('Control+s');
    expect(await stored(other)).toBe('Newer synthetic note');
    await editor(page).press('Meta+s');
    expect(await stored(other)).toBe('Newer synthetic note');
    await other.close();
  });

  for (const shortcut of ['Control+s', 'Meta+s']) {
    test(`clean ${shortcut} never overwrites a newer note map (${width})`, async ({ page, context }) => {
      await seed(page, width);
      const note = editor(page);
      // A successful local save must not arm a later retry.
      await note.fill('Successfully saved synthetic note');
      await note.press(shortcut);
      expect(await stored(page)).toBe('Successfully saved synthetic note');
      const other = await context.newPage();
      await other.goto('/');
      await expect(editor(other)).toHaveValue('Successfully saved synthetic note');
      await editor(other).fill('Newer synthetic note');
      await editor(other).evaluate(el => el.blur());
      await other.evaluate(key => {
        const current = JSON.parse(localStorage.getItem(key) || '{}');
        localStorage.setItem(key, JSON.stringify({ ...current, unrelated: 'Second synthetic note' }));
      }, key);
      const before = await other.evaluate(key => localStorage.getItem(key), key);
      await expect(note).toHaveValue('Successfully saved synthetic note');
      await note.press(shortcut);
      await expect(note).toBeFocused();
      expect(await other.evaluate(key => localStorage.getItem(key), key)).toBe(before);
      await other.close();
    });
  }

  test(`denied storage keeps the draft and a keyboard retry saves it (${width})`, async ({ page, context }) => {
    await seed(page, width);
    const note = editor(page);
    await page.evaluate(key => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k, value) {
        if (k === key) throw new DOMException('Synthetic denial', 'QuotaExceededError');
        return original.call(this, k, value);
      };
      const w = window as Window & { restoreNoteStorage?: () => void };
      w.restoreNoteStorage = () => { Storage.prototype.setItem = original; };
    }, key);
    await note.fill('Keep unsaved synthetic draft');
    await note.press('Control+s');
    await expect(note).toHaveValue('Keep unsaved synthetic draft');
    await expect(page.getByText(/Browser storage is unavailable/)).toBeVisible();
    expect(await stored(page)).toBe('Original synthetic note');
    await page.evaluate(() => (window as Window & { restoreNoteStorage?: () => void }).restoreNoteStorage?.());
    await note.press('Control+s');
    expect(await stored(page)).toBe('Keep unsaved synthetic draft');
    await expect(page.getByText(/Browser storage is unavailable/)).toHaveCount(0);
    const other = await context.newPage();
    await other.goto('/');
    await expect(editor(other)).toHaveValue('Keep unsaved synthetic draft');
    await editor(other).fill('Newer after retry');
    await editor(other).evaluate(el => el.blur());
    await note.press('Meta+s');
    expect(await stored(other)).toBe('Newer after retry');
    await other.close();
  });

  test(`a held card timer cannot repopulate cleared owner notes before reload (${width})`, async ({ page }) => {
    await seed(page, width, true);
    const note = editor(page);
    await note.fill('Pending private draft');
    await page.evaluate(key => {
      sessionStorage.removeItem('basel-ds-unlock-v1');
      localStorage.removeItem(key);
    }, key);
    await page.waitForTimeout(500);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
    await note.press('Control+s');
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
  });

  test(`owner sign-out clears a recently edited note and every programme's private notes (${width})`, async ({ page }) => {
    await seed(page, width, true);
    const note = editor(page);
    await note.fill('Pending private draft');
    if (width === 390) await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    if (width === 390) await page.getByRole('button', { name: 'More', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Owner sign in', exact: true })).toBeVisible();
    await page.waitForTimeout(450);
    expect(await stored(page)).toBe('');
    expect(await page.evaluate(otherKey => localStorage.getItem(otherKey), otherKey)).toBeNull();
  });
}
