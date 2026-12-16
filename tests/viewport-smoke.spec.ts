import { test, expect } from '@playwright/test';
import { clearPlanStorage, loadExampleOutline } from './helpers';

/**
 * Critical UI smoke across phone / phablet / tablet widths (360 / 390 / 768).
 * Bound to the viewport-* Playwright projects in playwright.config.ts.
 */
test.describe('viewport critical UI smoke', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearPlanStorage(page);
    await page.reload();
  });

  test('publishes consistent crawler and link-preview metadata', async ({ page, request }) => {
    const canonical = 'https://baselcal.vercel.app/';
    const imageUrl = canonical + 'og-image.png';
    const content = (selector: string) => page.locator('head ' + selector);
    await expect(page).toHaveTitle(/BaselCal.*Unofficial/);
    await expect(content('link[rel="canonical"]')).toHaveAttribute('href', canonical);
    await expect(content('meta[name="description"]')).toHaveAttribute('content', /Unofficial/);
    await expect(content('meta[property="og:title"]')).toHaveAttribute('content', await page.title());
    await expect(content('meta[property="og:description"]')).toHaveAttribute('content', /Unofficial/);
    await expect(content('meta[property="og:type"]')).toHaveAttribute('content', 'website');
    await expect(content('meta[property="og:url"]')).toHaveAttribute('content', canonical);
    await expect(content('meta[property="og:image"]')).toHaveAttribute('content', imageUrl);
    await expect(content('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    await expect(content('meta[name="twitter:image"]')).toHaveAttribute('content', imageUrl);
    const structuredData = JSON.parse((await content('script[type="application/ld+json"]').textContent()) ?? '');
    expect(structuredData).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      url: canonical,
      applicationCategory: 'EducationalApplication',
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'CHF' },
      description: expect.stringMatching(/Unofficial/),
    });
    const [robots, sitemap, image] = await Promise.all([
      request.get('/robots.txt'),
      request.get('/sitemap.xml'),
      request.get('/og-image.png'),
    ]);
    expect(robots.ok()).toBe(true);
    expect(sitemap.ok()).toBe(true);
    expect(image.ok()).toBe(true);
    expect(await robots.text()).toContain('Sitemap: ' + canonical + 'sitemap.xml');
    expect(await sitemap.text()).toContain('<loc>' + canonical + '</loc>');
    expect(image.headers()['content-type']).toContain('image/png');
    const png = await image.body();
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  test('shell, progress, and primary nav remain usable', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'UniBasel DS Planner' })).toBeVisible();
    await expect(page.getByText('Curriculum Progress')).toBeVisible();
    await expect(page.getByRole('button', { name: /Course Discovery/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Timetable view' })).toBeVisible();

    const discovery = page.getByRole('button', { name: /Course Discovery/i });
    await discovery.click();
    await expect(page.getByRole('dialog', { name: 'Degree requirements roadmap' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Degree requirements roadmap' })).toHaveCount(0);
  });

  test('timetable agenda path works after loading a plan', async ({ page }) => {
    await loadExampleOutline(page);
    await page.getByRole('button', { name: 'Timetable view' }).click();
    await expect(page.getByRole('heading', { name: /Weekly Timetable Preview/i })).toBeVisible();

    const width = page.viewportSize()?.width ?? 1280;
    if (width <= 720) {
      await expect(page.getByLabel('Day-by-day agenda view')).toBeVisible();
    } else {
      await expect(page.locator('.timetable-grid')).toBeVisible();
    }
  });

  test('course code copy control is distinct from title link', async ({ page }) => {
    await loadExampleOutline(page);
    const codeBtn = page.getByRole('button', { name: /Copy course code/i }).first();
    await expect(codeBtn).toBeVisible();
    const titleLink = page.locator('.course-card h4 a').first();
    await expect(titleLink).toBeVisible();
    await expect(titleLink).toHaveAttribute('title', /opens official course page$/i);
  });
});

test('first load uses local fonts without contacting Google Fonts', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/');
  const families = await page.evaluate(async () => {
    const samples = ['400 16px Archivo', '600 24px Fraunces', '400 12px "IBM Plex Mono"'];
    return Promise.all(samples.map(async sample =>
      (await document.fonts.load(sample, 'Basel 123')).some(face => face.status === 'loaded')));
  });
  expect(families).toEqual([true, true, true]);
  const urls = requests.map(url => new URL(url));
  const fonts = urls.filter(url => url.pathname.endsWith('.woff2'));
  expect(fonts.length).toBeGreaterThanOrEqual(3);
  expect(fonts.every(url => url.origin === new URL(baseURL ?? page.url()).origin)).toBe(true);
  expect(urls.filter(url => ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname))).toEqual([]);
  expect(await page.locator('link[rel="preconnect"][href*="fonts.google"]').count()).toBe(0);
});
