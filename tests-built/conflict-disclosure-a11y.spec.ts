import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`Timetable conflict details keep a stable disclosure target (${theme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(value => {
        localStorage.setItem('basel-ds-theme', JSON.stringify(value));
        localStorage.setItem('basel-plan-v7:data-science', JSON.stringify({
          s1: ['M-12246', 'S-45402'], s2: [], s3: [], s4: [],
        }));
      }, theme);
      await page.addInitScript({ path: axePath });
      await page.goto('/');

      const matching = page.getByRole('button', { name: /Numerical Methods.*vs Foundations of Distributed Systems/ });
      await expect(matching).toHaveCount(2);
      const targets: string[] = [];
      for (const day of ['Tuesday', 'Thursday']) {
        const toggle = page.getByRole('button', { name: new RegExp(`^${day} .*Numerical Methods.*vs Foundations of Distributed Systems`) });
        await expect(toggle).toHaveCount(1);
        const target = await toggle.getAttribute('aria-controls');
        expect(target).toBeTruthy();
        expect(targets).not.toContain(target);
        targets.push(target!);
        const details = page.locator(`[id="${target}"]`);
        await expect(details).toHaveCount(1);
        await expect(details).toBeHidden();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByRole('region', { name: 'Conflict details' })).toHaveCount(0);

        await toggle.press('Enter');
        await expect(toggle).toBeFocused();
        await expect(toggle).toHaveCSS('outline-style', 'solid');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(details).toBeVisible();
        await expect(page.getByRole('region', { name: 'Conflict details' })).toHaveCount(1);
        await expect(details).toContainText(day);
        const violations = await details.evaluate(async element => {
          const { axe } = window as Window & { axe?: typeof import('axe-core') };
          if (!axe) throw new Error('axe did not load');
          return (await axe.run(element, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })).violations.map(rule => rule.id);
        });
        expect(violations).toEqual([]);

        await toggle.press('Space');
        await expect(toggle).toBeFocused();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(toggle).toHaveAttribute('aria-controls', target!);
        await expect(details).toHaveCount(1);
        await expect(details).toBeHidden();
        await expect(page.getByRole('region', { name: 'Conflict details' })).toHaveCount(0);
      }
    });
  }
}
