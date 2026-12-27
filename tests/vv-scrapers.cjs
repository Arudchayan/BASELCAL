const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { promisify } = require('node:util');
const { chromium } = require('playwright');
const {
  parseCourseDetail,
  parseManifestDetail,
  parseModuleTree,
  parseOfficialDetail,
  parseOfficialSearch,
  parseRefreshDetail,
  parseRefreshSearch,
  parseValidationDetail,
} = require('../vv_parsers.cjs');

const fixtureDir = path.join(__dirname, 'fixtures/vv');
const fixture = (name) => fs.readFileSync(path.join(fixtureDir, name), 'utf8');
const opts = process.env.VV_TEST_CHROMIUM ? { executablePath: process.env.VV_TEST_CHROMIUM } : {};
let server;
let browser;
let page;
before(async () => {
  server = await chromium.launchServer(opts);
  browser = await chromium.connect(server.wsEndpoint());
  page = await browser.newPage();
  await page.route('**/*', (route) => route.abort());
});
after(async () => {
  await browser?.close();
  await server?.close();
});

const examples = [
  ['301984', '20980', 'Scientific Computing', 6, 'Volker Roth', 'Monday', '10:15 - 12:00', 'U1.141', /January 14, 2027/, 'English', 2],
  ['301992', '15731', 'Multimedia Retrieval', 6, 'Roger Weber', 'Friday', '15:15 - 18:00', '05.002', /January 8, 2027/, 'English', 1],
  ['301993', '45400', 'Planning and Optimization', 8, 'Malte Helmert', 'Monday', '14:15 - 16:00', '00.003', /January 27, 2027/, 'English', 2],
  ['302747', '10493', 'Einführung in die Statistik', 3, 'Jiří Černý', 'Wednesday', '08:15 - 10:00', '001', /Schriftliches Examen/, 'German', 2],
  ['285934', '66096', 'Mathematics of Data Science', 8, 'Lorenzo Baldassari', 'Monday', '16:15 - 18:00', '119', /14\.01\.2025/, 'English', 3],
];

for (const [vvId, code, title, cp, lecturer, day, time, room, exam, language, count] of examples) {
  test(`recorded VV detail ${vvId}: title, credits, staff, teaching and exam`, async () => {
    await page.setContent(fixture(`detail-${vvId}.html`));
    const [catalog, manifest, refresh, official, validation] = await Promise.all([
      parseCourseDetail, parseManifestDetail, parseRefreshDetail, parseOfficialDetail, parseValidationDetail,
    ].map((parser) => page.evaluate(parser)));
    assert.ok(catalog.heading.startsWith(`${code}-01 - `));
    assert.ok(catalog.heading.endsWith(`: ${title} (${cp} CP)`));
    assert.ok(catalog.lecturers.startsWith(lecturer));
    assert.equal(catalog.language, language);
    assert.match(catalog.exam, exam);
    assert.equal(catalog.schedule.length, count);
    assert.equal(catalog.schedule[0].day, day);
    assert.equal(catalog.schedule[0].time, time);
    assert.ok(catalog.schedule[0].room.endsWith(room));
    assert.deepEqual(manifest.schedule, catalog.schedule);
    assert.equal(manifest.exam, catalog.exam);
    assert.deepEqual(refresh.schedule, catalog.schedule);
    assert.match(refresh.perf['Assessment details'], exam);
    assert.equal(official.code, code);
    assert.equal(official.h2, catalog.heading);
    assert.equal(official.event.Lecturers, catalog.lecturers);
    assert.equal(official.cond['Language of instruction'], language);
    assert.match(official.perf['Assessment details'], exam);
    assert.equal(validation.lecturers, catalog.lecturers);
    assert.equal(validation.language, language);
    assert.deepEqual(validation.schedule, catalog.schedule);
  });
}

test('module tree links keep official detail IDs and linked sections separate', async () => {
  await page.setContent(fixture('module-systems.html'));
  const entries = await page.locator('[role="treeitem"]').first().evaluate(parseModuleTree);
  assert.deepEqual(entries.map(({ code, cp, vvId, section }) => [code, cp, vvId, section]), [
    ['45402', 8, '301991', '01'], ['15731', 6, '301992', '01'], ['45402', 8, '305500', '02'],
  ]);
  assert.equal(entries[1].title, 'Multimedia Retrieval');
  assert.match(entries[1].scheduleSummary, /Roger Weber.*Friday 15\.15-18\.00/);
});

test('recorded search row connects the code, credits and VV detail ID', async () => {
  await page.setContent(fixture('search-15731.html'));
  const [refresh, official] = await Promise.all([
    page.evaluate(parseRefreshSearch, '15731'), page.evaluate(parseOfficialSearch, '15731'),
  ]);
  const expected = { cp: 6, detailId: '301992', title: 'Multimedia Retrieval', no: '15731-01' };
  for (const results of [refresh, official]) {
    assert.equal(results.length, 1);
    for (const [key, value] of Object.entries(expected)) assert.equal(results[0][key], value);
  }
  assert.deepEqual(await page.evaluate(parseRefreshSearch, '99999'), []);
});

test('actual catalog CLI replays a saved audit and fails closed on an empty response', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-scraper-test-'));
  try {
    fs.mkdirSync(path.join(cwd, 'src'));
    const courseFile = path.join(cwd, 'src/courses.ts');
    const beforeBytes = 'export const COURSES = [{"id":"test","code":"15731","url":"https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301992","title":"Known title","lecturer":"Known lecturer","description":"Keep this description","schedule":[{"day":"Friday","time":"15:15 - 18:00","room":"Known room"}]}];\n';
    fs.writeFileSync(courseFile, beforeBytes);
    fs.writeFileSync(path.join(cwd, 'coverage_policy.json'), '{}');
    const preload = path.join(cwd, 'offline.cjs');
    // Use real Chromium and the real CLI. Only navigation and the clock are replaced.
    fs.writeFileSync(preload, `
      const fs = require('node:fs');
      const { chromium } = require(${JSON.stringify(require.resolve('playwright'))});
      const ISO = '2026-12-12T00:00:00.000Z';
      Date.prototype.toISOString = () => ISO;
      chromium.launch = async () => {
        const browser = await chromium.connect(process.env.VV_TEST_FIXTURE_WS);
        const newPage = browser.newPage.bind(browser);
        browser.newPage = async () => {
          const page = await newPage();
          await page.route('**/*', (route) => route.abort());
          page.goto = async (url) => {
            if (url !== 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301992') {
              throw new Error('Unexpected catalogue request: ' + url);
            }
            await page.setContent(process.env.VV_EMPTY ? '<html><body></body></html>'
              : fs.readFileSync(${JSON.stringify(path.join(fixtureDir, 'detail-301992.html'))}, 'utf8'));
            if (process.env.VV_INTERVAL !== undefined && process.env.VV_INTERVAL !== '__original__') {
              await page.locator('#room .table-interval tbody tr td:nth-child(3)').first()
                .evaluate((cell, interval) => { cell.textContent = interval; }, process.env.VV_INTERVAL);
            }
            const extra = process.env.VV_EXTRA_SCHEDULE_ROW;
            if (extra) {
              await page.locator('#room .table-interval tbody tr').first().evaluate((row, extra) => {
                const clone = row.cloneNode(true);
                const cells = clone.querySelectorAll('td');
                if (extra === 'presentation') {
                  const empty = row.cloneNode(true);
                  empty.querySelectorAll('td').forEach(cell => { cell.textContent = ''; });
                  const note = document.createElement('tr');
                  const cell = document.createElement('td');
                  cell.colSpan = 4;
                  cell.textContent = 'Schedule note';
                  note.append(cell);
                  row.after(empty, note);
                  return;
                }
                if (extra === 'room-only' || extra === 'cadence-only') {
                  cells[1].textContent = '';
                  cells[2].textContent = '';
                  cells[extra === 'room-only' ? 0 : 3].textContent = '';
                } else {
                  cells[1].textContent = extra;
                }
                row.after(clone);
              }, extra);
            }
            if (process.env.VV_BLANK_ROOM) {
              await page.locator('#room .table-interval tbody tr td:nth-child(4)').first()
                .evaluate((cell) => { cell.textContent = ''; });
            }
          };
          return page;
        };
        return browser;
      };
    `);
    const run = async (mode, interval, ...args) => {
      try {
        const { stdout, stderr } = await promisify(execFile)(process.execPath, ['--require', preload,
          path.join(__dirname, '../scrape_catalog_details.cjs'), ...args], {
          cwd, env: { ...process.env, VV_TEST_FIXTURE_WS: server.wsEndpoint(),
            VV_EMPTY: mode === 'empty' ? '1' : '', VV_BLANK_ROOM: mode === 'blank-room' ? '1' : '',
            VV_INTERVAL: interval ?? '__original__',
            VV_EXTRA_SCHEDULE_ROW: mode.startsWith('row:') ? mode.slice(4) : '' },
          encoding: 'utf8', timeout: 6000,
        });
        return { status: 0, stdout, stderr };
      } catch (error) {
        return { status: error.code, stderr: error.stderr, error };
      }
    };
    const audit = await run('recorded');
    assert.equal(audit.status, 0, audit.stderr || String(audit.error));
    assert.equal(fs.readFileSync(path.join(cwd, 'vv_catalog_details.json'), 'utf8'), fixture('catalog-audit.json'));
    assert.equal(fs.readFileSync(courseFile, 'utf8'), beforeBytes);

    const empty = await run('empty', undefined, '--apply');
    assert.equal(empty.status, 1, empty.stderr || String(empty.error));
    assert.match(empty.stderr, /Refusing to refresh.*301992/);
    assert.equal(fs.readFileSync(courseFile, 'utf8'), beforeBytes);

    const blankRoom = await run('blank-room', undefined, '--apply');
    assert.equal(blankRoom.status, 0, blankRoom.stderr || String(blankRoom.error));
    const [updated] = JSON.parse(fs.readFileSync(courseFile, 'utf8')
      .replace('export const COURSES = ', '').replace(/;\s*$/, ''));
    assert.equal(updated.lecturer, 'Roger Weber');
    assert.equal(updated.description, 'Keep this description');
    assert.deepEqual(updated.schedule, [{ day: 'Friday', time: '15:15 - 18:00', room: 'Known room' }]);

    const readCatalogue = () => JSON.parse(fs.readFileSync(courseFile, 'utf8')
      .replace('export const COURSES = ', '').replace(/;\s*$/, ''));
    const putCatalogue = (course) => fs.writeFileSync(courseFile, `export const COURSES = ${JSON.stringify([course])};\n`);
    const [before] = JSON.parse(beforeBytes.replace('export const COURSES = ', '').replace(/;\s*$/, ''));
    const officialRoom = JSON.parse(fixture('catalog-audit.json')).details['301992'].schedule[0].room;
    const blocks = [
      { day: 'Friday', time: '15:15 - 18:00', room: officialRoom, from: '2026-09-18', until: '2026-10-09' },
      { day: 'Friday', time: '15:15 - 18:00', room: officialRoom, from: '2026-10-23', until: '2026-12-18' },
    ];
    putCatalogue({ ...before, schedule: blocks });
    const bounded = await run('recorded', undefined, '--apply');
    assert.equal(bounded.status, 0, bounded.stderr || String(bounded.error));
    assert.deepEqual(readCatalogue()[0].schedule, blocks);
    assert.match(bounded.stdout, /Kept dated schedule/);

    for (const interval of ['09.15–', '09:70 - 12:00', '12:00 - 09:15', '']) {
      putCatalogue(before);
      const bytes = fs.readFileSync(courseFile);
      const rejected = await run('recorded', interval, '--apply');
      assert.equal(rejected.status, 1, `Invalid interval ${JSON.stringify(interval)} was not rejected`);
      assert.match(rejected.stderr, /Refusing to refresh .*301992.*invalid session/i);
      assert.deepEqual(fs.readFileSync(courseFile), bytes);
    }

    for (const row of ['room-only', 'cadence-only', 'Funday', 'Freitag']) {
      putCatalogue(before);
      const bytes = fs.readFileSync(courseFile);
      const auditFile = path.join(cwd, 'vv_catalog_details.json');
      fs.unlinkSync(auditFile);
      const mixed = await run(`row:${row}`, undefined, '--apply');
      assert.equal(mixed.status, 1, `Malformed second row ${row} was not rejected`);
      assert.match(mixed.stderr, /Refusing to refresh .*301992.*invalid session/i);
      assert.deepEqual(fs.readFileSync(courseFile), bytes);
      const audited = JSON.parse(fs.readFileSync(auditFile, 'utf8')).details['301992'].schedule;
      assert.equal(audited.length, 2);
      assert.equal(audited[0].day, 'Friday');
    }

    for (const [row, expectedDays] of [['Sunday', ['Friday', 'Sunday']], ['presentation', ['Friday']]]) {
      putCatalogue(before);
      const accepted = await run(`row:${row}`, undefined, '--apply');
      assert.equal(accepted.status, 0, accepted.stderr || String(accepted.error));
      assert.deepEqual(readCatalogue()[0].schedule.map(({ day }) => day), expectedDays);
    }

    for (const interval of ['09.15–12.00', '9:15—12:00']) {
      putCatalogue(before);
      const normalized = await run('recorded', interval, '--apply');
      assert.equal(normalized.status, 0, normalized.stderr || String(normalized.error));
      assert.deepEqual(readCatalogue()[0].schedule,
        [{ day: 'Friday', time: '09:15 - 12:00', room: officialRoom }]);
    }
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('drift reader accepts a real VV detail fixture and rejects a non-OK listing', async () => {
  const { readListing } = require('../scripts/vv-drift.cjs');
  const context = await browser.newContext();
  try {
    const url = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301984';
    await context.route(url, route => route.fulfill({
      contentType: 'text/html',
      body: fixture('detail-301984.html'),
    }), { times: 1 });
    const detail = await readListing(context, '301984');
    assert.match(detail.heading, /^20980-01/);
    assert(detail.schedule.some(row => row.room.includes('U1.141')));
    await context.route(url, route => route.fulfill({ status: 503, body: 'Unavailable' }));
    await assert.rejects(readListing(context, '301984'), /VV unavailable/);
    assert.equal(context.pages().length, 0);
  } finally {
    await context.close();
  }
});

test('applying an older VV cache ignores the generic prerequisite and accepts real requirements', () => {
  const { applyScrape } = require('../scrape_and_apply_vv.cjs');
  const course = { id: 'AD-62060' };
  const apply = prerequisites => applyScrape([course], {
    [course.id]: { status: 'ok', prerequisites },
  });
  const placeholder = 'None specifically required, but general bachelor-level background is assumed.';
  apply(placeholder);
  assert.equal(course.prerequisites, undefined);
  apply('Linear algebra');
  apply(placeholder);
  assert.equal(course.prerequisites, 'Linear algebra');
});
