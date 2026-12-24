import { expect, test, type Page } from '@playwright/test';
import { loadExampleOutline } from '../tests/helpers';

// A transport which deliberately ignores abort: both response and JSON can
// settle after cancellation. Never contact a live unlock endpoint.
type HeldUnlock = {
  signal: AbortSignal | undefined;
  body: string;
  headers: (status: number) => void;
  json: (data: unknown) => void;
  deny: () => void;
  reading: boolean;
};
type TestWindow = Window & { heldUnlocks: HeldUnlock[] };
const held = (page: Page, index: number) => page.evaluate(i => {
  const request = (window as TestWindow).heldUnlocks[i];
  return { aborted: request.signal?.aborted ?? false, reading: request.reading, body: request.body };
}, index);
const count = (page: Page) => page.evaluate(() => (window as TestWindow).heldUnlocks.length);
const release = (page: Page, index: number, status = 200, data: unknown = { ok: true, config: { admissionTarget: 12 } }) =>
  page.evaluate(({ index, status, data }) => {
    const request = (window as TestWindow).heldUnlocks[index];
    request.headers(status);
    request.json(data);
  }, { index, status, data });

const bytes = (page: Page) => page.evaluate(() => ({
  plan: Object.entries(localStorage).filter(([key]) =>
    key.startsWith('basel-plan-v7:') || key.startsWith('basel-ds-plan') || key === 'basel-ds-admission-target').sort(),
  owner: sessionStorage.getItem('basel-ds-unlock-v1'),
}));

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    for (const reducedMotion of ['reduce', 'no-preference'] as const) {
      test(`cancelled owner login cannot apply late overlay (${width}, ${theme}, ${reducedMotion})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ reducedMotion });
        await page.addInitScript(theme => {
          localStorage.setItem('basel-ds-theme', JSON.stringify(theme));
          const requests: HeldUnlock[] = [];
          (window as TestWindow).heldUnlocks = requests;
          const original = window.fetch.bind(window);
          window.fetch = (input, init) => {
            if (new URL(String(input), location.href).pathname !== '/api/unlock') return original(input, init);
            let json!: (data: unknown) => void;
            const body = new Promise<unknown>(resolve => { json = resolve; });
            return new Promise<Response>((resolve, reject) => {
              const request: HeldUnlock = {
                signal: init?.signal ?? undefined, body: String(init!.body),
                reading: false, json,
                headers: status => resolve({
                  ok: status === 200, status,
                  json: () => { request.reading = true; return body; },
                } as Response),
                deny: () => reject(new Error('synthetic network denial')),
              };
              requests.push(request);
            });
          };
        }, theme);
        await page.goto('/');
        await loadExampleOutline(page);
        const baseline = await bytes(page);
        expect(baseline.owner).toBeNull();
        const modal = page.getByRole('dialog', { name: 'Owner login' });
        const open = async () => {
          const more = page.getByRole('button', { name: 'More', exact: true });
          if (await more.isVisible()) await more.click();
          await page.getByRole('button', { name: 'Owner sign in' }).click();
          await expect(modal.getByRole('button', { name: 'Close login' })).toBeFocused();
          await modal.getByLabel('Username').fill('synthetic-owner');
          await modal.getByLabel('Password').fill('synthetic-password');
        };
        const submit = async (index: number) => {
          const button = modal.getByRole('button', { name: 'Sign in', exact: true });
          await button.click();
          await expect.poll(() => count(page)).toBe(index + 1);
          await expect(modal.getByRole('button', { name: 'Signing in…' })).toHaveAttribute('aria-disabled', 'true');
          expect(JSON.parse((await held(page, index)).body)).toEqual({ username: 'synthetic-owner', password: 'synthetic-password' });
        };
        const dismiss = async (method: 'button' | 'escape' | 'backdrop') => {
          if (method === 'button') await modal.getByRole('button', { name: 'Close login' }).click();
          else if (method === 'escape') await page.keyboard.press('Escape');
          else await page.locator('.login-backdrop').click({ position: { x: 2, y: 2 } });
        };

        // Settle immediately after dismissal, before an ordinary exit animation
        // ends. Include a response whose JSON was already in progress.
        for (const [index, method] of ['button', 'escape', 'backdrop'].entries()) {
          await open();
          await submit(index);
          if (method === 'escape') {
            await page.evaluate(i => (window as TestWindow).heldUnlocks[i].headers(200), index);
            await expect.poll(async () => (await held(page, index)).reading).toBe(true);
          }
          await dismiss(method as 'button' | 'escape' | 'backdrop');
          await release(page, index);
          await expect(modal).toHaveCount(0);
          expect(await bytes(page)).toEqual(baseline);
          expect((await held(page, index)).aborted).toBe(true);
        }

        // Close/reopen, settle a stale success while the new attempt is held,
        // then let the current denial and successful retry finish normally.
        await open();
        await submit(3);
        await dismiss('button');
        await expect(modal).toHaveCount(0);
        await open();
        await submit(4);
        await page.keyboard.press('Enter');
        expect(await count(page)).toBe(5);
        await release(page, 3);
        await expect(modal.getByRole('button', { name: 'Signing in…' })).toHaveAttribute('aria-disabled', 'true');
        expect(await bytes(page)).toEqual(baseline);
        await release(page, 4, 401, { ok: false });
        await expect(modal.getByRole('alert')).toHaveText('Invalid login');
        await expect(modal.getByRole('button', { name: 'Sign in' })).toHaveAttribute('aria-disabled', 'false');
        await submit(5);
        await dismiss('escape');
        await page.evaluate(() => (window as TestWindow).heldUnlocks[5].deny());
        await expect(modal).toHaveCount(0);
        expect(await bytes(page)).toEqual(baseline);
        await open();
        await submit(6);
        await release(page, 6, 200, { ok: true, config: { admissionTarget: 8 } });
        await expect(modal).toHaveCount(0);
        await expect.poll(async () => (await bytes(page)).owner).toBe(JSON.stringify({ admissionTarget: 8 }));
      });
    }
  }
}

test('does not start an unlock when the first lazy transport load settles after cancellation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let chunks = 0;
  let calls = 0;
  let unblock!: () => void;
  const gate = new Promise<void>(resolve => { unblock = resolve; });
  await page.route('**/assets/loginUnlock-*.js', async route => {
    chunks++;
    await gate;
    await route.continue();
  });
  await page.route('**/api/unlock', route => {
    calls++;
    return route.fulfill({ json: { ok: true, config: { admissionTarget: 8 } } });
  });
  try {
    await page.goto('/');
    expect(chunks).toBe(0);
    const modal = page.getByRole('dialog', { name: 'Owner login' });
    const open = async () => {
      await page.getByRole('button', { name: 'Owner sign in' }).click();
      await modal.getByLabel('Username').fill('synthetic-owner');
      await modal.getByLabel('Password').fill('synthetic-password');
    };
    await open();
    expect(chunks).toBe(0);
    await modal.getByRole('button', { name: 'Sign in' }).click();
    await expect.poll(() => chunks).toBe(1);
    await modal.getByRole('button', { name: 'Close login' }).click();
    await expect(modal).toHaveCount(0);
    const chunkResponse = page.waitForResponse(response => /\/assets\/loginUnlock-.*\.js$/.test(response.url()));
    unblock();
    await (await chunkResponse).finished();
    await open();
    expect(calls).toBe(0);
    await modal.getByRole('button', { name: 'Sign in' }).click();
    await expect(modal).toHaveCount(0);
    expect(calls).toBe(1);
    await expect.poll(async () => (await bytes(page)).owner).toBe(JSON.stringify({ admissionTarget: 8 }));
  } finally {
    unblock();
  }
});
