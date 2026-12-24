import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Quick Tips announces replies and exposes scrollable history (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 640 });
      await page.addInitScript(theme => localStorage.setItem('basel-ds-theme', JSON.stringify(theme)), theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');
      const opener = page.getByRole('button', { name: 'Open quick tips' });
      await opener.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Quick tips' });
      const close = dialog.getByRole('button', { name: 'Close tips' });
      const history = dialog.getByRole('log', { name: 'Tip conversation' });
      await expect(dialog).toHaveCSS('opacity', '1');
      await expect(close).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(history).toBeFocused();
      await expect(history).toHaveCSS('outline-style', 'solid');
      await expect(history).toHaveAttribute('aria-live', 'polite');

      await page.keyboard.press('Tab');
      const question = dialog.getByRole('textbox', { name: 'Tip question' });
      await expect(question).toBeFocused();
      for (const text of ['math', 'electives', 'thesis', 'total', 'ml', 'thesis']) {
        await question.fill(text);
        await page.keyboard.press('Enter');
      }
      await expect(question).toBeFocused();
      await expect(question).toHaveValue('');
      const last = history.getByText(/Thesis block is exactly/).last();
      await expect(last).toBeInViewport({ ratio: 1 });
      const state = await history.evaluate(el => ({ top: el.scrollTop, bottom: el.scrollHeight-el.clientHeight-el.scrollTop }));
      expect(state.top).toBeGreaterThan(0);
      expect(state.bottom).toBeLessThanOrEqual(2);
      await page.keyboard.press('Shift+Tab');
      await expect(history).toBeFocused();
      await page.keyboard.press('Home');
      await expect.poll(() => history.evaluate(el => el.scrollTop)).toBe(0);
      await page.keyboard.press('End');
      await expect.poll(() => history.evaluate(el => el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThanOrEqual(2);

      const violations = await dialog.evaluate(async el => {
        const axe = (window as Window & { axe?: typeof import('axe-core') }).axe;
        if (!axe) throw new Error('axe unavailable');
        const { violations } = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
        return violations.filter(x => ['serious', 'critical'].includes(x.impact ?? '')).map(x => ({ id: x.id, nodes: x.nodes.map(n=>n.target) }));
      });
      expect(violations).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}

for (const width of [390, 1280]) {
  test(`closing Quick Tips does not steal focus during its exit animation (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const opener = page.getByRole('button', { name: 'Open quick tips' });
    const dialog = page.getByRole('dialog', { name: 'Quick tips' });
    const timetable = page.getByRole('button', { name: 'Timetable view' });
    await opener.press('Enter');
    await expect(dialog).toHaveCSS('opacity', '1');
    const target = await timetable.boundingBox();
    if (!target) throw new Error('Timetable view must be visible');
    await page.keyboard.press('Escape');
    await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
    await expect(timetable).toBeFocused();
    await expect(dialog).toHaveCount(0);
    await expect(timetable).toBeFocused();
    await expect(timetable).toHaveAttribute('aria-pressed', 'true');

    await opener.press('Enter');
    await expect(dialog).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}
