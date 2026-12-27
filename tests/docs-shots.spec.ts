import { test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { loadExampleOutline } from './helpers';

test('write README screenshots', async ({ page }) => {
  test.skip(!process.env.DOCS_SHOTS, 'Set DOCS_SHOTS=1 to refresh docs/screenshots');
  await mkdir('docs/screenshots', { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Find courses' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'docs/screenshots/board-empty.png', fullPage: true });

  await page.getByRole('button', { name: 'Owner sign in' }).click();
  await page.getByRole('button', { name: 'Close login' }).waitFor();
  await page.screenshot({ path: 'docs/screenshots/login.png' });
  await page.getByRole('button', { name: 'Close login' }).click();

  await loadExampleOutline(page);
  await page.getByText(/All degree buckets satisfied \(120 CP\)/i).waitFor();
  await page.screenshot({ path: 'docs/screenshots/board-example.png', fullPage: true });

  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByRole('heading', { name: /Weekly Timetable Preview/i }).waitFor();
  await page.screenshot({ path: 'docs/screenshots/timetable.png', fullPage: true });

  await page.getByRole('button', { name: 'Board view' }).click();
  await page.getByRole('button', { name: /Course Discovery/i }).click();
  await page.getByRole('button', { name: 'Return to Planner' }).waitFor();
  await page.screenshot({ path: 'docs/screenshots/explorer.png' });
});
