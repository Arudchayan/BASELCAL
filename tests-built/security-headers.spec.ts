import { expect, test } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

test('serves enforced security headers on the built application', async ({ request }) => {
  const response = await request.head('/');
  expect(response.ok()).toBe(true);
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).toContain("script-src 'self'");
  expect(headers['content-security-policy']).toContain("connect-src 'self'");
  expect(headers['content-security-policy-report-only']).toBeUndefined();
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
});

test('keeps planning views, map tiles and same-origin API requests working under CSP', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.defineProperty(window, '__cspViolations', { value: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const consoleViolations: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /content security policy/i.test(message.text())) consoleViolations.push(message.text());
  });
  let tiles = 0;
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tiles++;
    return route.fulfill({ contentType: 'image/png', body: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64',
    ) });
  });
  await page.route('**/api/unlock', (route) => route.fulfill({ json: { ok: true, config: null } }));
  await page.route('**/api/unical-resolve', (route) => route.fulfill({ json: { events: [] } }));
  await page.goto('/');
  await loadExampleOutline(page);
  await page.getByRole('button', { name: 'Timetable view' }).click();
  await page.getByLabel('Timetable week date').fill('2026-09-21');
  await page.getByRole('button', { name: 'Show campus map and route' }).click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect.poll(() => tiles).toBeGreaterThan(0);
  // Exercise both forms with disposable same-origin mock responses.
  await page.getByRole('button', { name: 'Import UniCal calendar link' }).click();
  const unical = page.getByRole('dialog', { name: 'Import UniCal link' });
  await unical.getByLabel('UniCal URL').fill('https://unical.unibas.ch/calendar?e=00302775');
  await unical.getByRole('button', { name: 'Preview match' }).click();
  await expect(unical.getByText(/Analysis I/)).toBeVisible();
  await unical.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Owner sign in' }).click();
  const owner = page.getByRole('dialog', { name: 'Owner login' });
  await owner.getByLabel('Username').fill('synthetic-owner');
  await owner.getByLabel('Password').fill('synthetic-password');
  await owner.getByRole('button', { name: 'Sign in' }).click();
  await expect(owner).toHaveCount(0);
  await page.getByRole('button', { name: 'Course Discovery' }).click();
  await expect(page.getByRole('heading', { name: /degree requirements roadmap/i })).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, '__cspViolations'))).toEqual([]);
  expect(consoleViolations).toEqual([]);
});
