import { expect, test } from '@playwright/test';
import { COURSES } from '../src/courses';

const ids = ['S-17164', 'S-67924', 'S-45402'];
const courses = ids.map(id => COURSES.find(course => course.id === id)!);

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`comparison buttons identify their courses without changing the visible labels (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(({ ids, theme }) => {
        localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(ids));
        localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
      }, { ids, theme });
      await page.goto('/');
      await expect(page.locator('body')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
      await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
      const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
      for (const option of await picker.getByRole('checkbox').all()) await option.check();
      const opener = picker.getByRole('button', { name: 'Compare selected courses' });
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Compare courses' });
      const close = dialog.getByRole('button', { name: 'Close comparison' });
      await expect(close).toBeFocused();
      const actions = dialog.locator('.course-compare-card button');
      await expect(actions).toHaveText(['Add to Sem 1', 'Add to Sem 1', 'Add to Sem 1']);
      for (const course of courses) {
        await expect(dialog.getByRole('button', { name: `Add to Sem 1: ${course.title} (${course.code})`, exact: true })).toHaveCount(1);
      }

      await dialog.getByLabel('Check against semester').selectOption('s3');
      const course = courses[0];
      const add = dialog.getByRole('button', { name: `Add to Sem 3: ${course.title} (${course.code})`, exact: true });
      await add.press('Enter');
      const planned = dialog.getByRole('button', { name: `Already planned in Sem 3: ${course.title} (${course.code})`, exact: true });
      await expect(planned).toHaveAttribute('aria-disabled', 'true');
      await expect(planned).toBeFocused();
      await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science') ?? '{}').s3)).toEqual([course.id]);
      await dialog.getByLabel('Check against semester').selectOption('s1');
      await expect(planned).toBeVisible();
      await expect(planned).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}

test('keyboard comparison actions stay visible and work in a short mobile dialog', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(ids => {
    localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(ids));
  }, ids);
  await page.goto('/');
  await page.locator('summary.catalog-summary').press('Enter');
  await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
  const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
  for (const option of await picker.getByRole('checkbox').all()) await option.check();
  const opener = picker.getByRole('button', { name: 'Compare selected courses' });
  await opener.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Compare courses' });
  const close = dialog.getByRole('button', { name: 'Close comparison' });
  const semester = dialog.getByLabel('Check against semester');
  const results = dialog.getByRole('region', { name: 'Comparison details' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(semester).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(semester).toHaveValue('s2');
  await page.keyboard.press('Tab');
  await expect(results).toBeFocused();
  await page.keyboard.press('End');
  await expect.poll(() => results.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);

  const actions = results.getByRole('button', { name: /^Add to Sem 2:/ });
  await expect(actions).toHaveCount(3);
  for (const action of await actions.all()) {
    await page.keyboard.press('Tab');
    await expect(action).toBeFocused();
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport({ ratio: 1 });
  }

  const selected = await actions.last().getAttribute('aria-label');
  const course = courses.find(c => selected === `Add to Sem 2: ${c.title} (${c.code})`)!;
  expect(course).toBeDefined();
  await page.keyboard.press('Enter');
  const planned = results.getByRole('button', { name: `Already planned in Sem 2: ${course.title} (${course.code})`, exact: true });
  await expect(planned).toHaveAttribute('aria-disabled', 'true');
  await expect(planned).toBeFocused();
  await expect(planned).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basel-plan-v7:data-science') ?? '{}').s2)).toEqual([course.id]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

for (const width of [390, 1280]) {
  test(`comparison names the actual planned semester of an excluded project variant (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('basel-shortlist-v7:data-science', JSON.stringify(['ML-PROJ12', 'ML-PROJ6', 'S-17164']));
      localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({ s1: [], s2: ['ML-PROJ6'], s3: [], s4: [] }));
    });
    await page.goto('/');
    if (width === 390) await page.locator('summary.catalog-summary').press('Enter');
    await page.getByRole('checkbox', { name: 'Wishlist only' }).check();
    const picker = page.getByRole('group', { name: 'Compare 2 or 3 wishlist courses' });
    for (const option of await picker.getByRole('checkbox').all()) await option.check();
    const opener = picker.getByRole('button', { name: 'Compare selected courses' });
    await opener.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Compare courses' });
    const blocked = dialog.getByRole('button', { name: 'Variant already planned in Sem 2: Machine Learning Project (12 CP) (Learning contract)', exact: true });
    const planned = dialog.getByRole('button', { name: 'Already planned in Sem 2: Machine Learning Project (6 CP) (Learning contract)', exact: true });
    await expect(blocked).toHaveAttribute('aria-disabled', 'true');
    await expect(planned).toHaveAttribute('aria-disabled', 'true');
    await dialog.getByLabel('Check against semester').selectOption('s4');
    await expect(blocked).toBeVisible();
    await expect(planned).toBeVisible();
    const before = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    await blocked.press('Enter');
    await expect(blocked).toBeFocused();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toBe(before);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  });
}
