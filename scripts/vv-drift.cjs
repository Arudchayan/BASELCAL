// Read-only recurring timetable audit. Do not apply the results to the catalogue.
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { parseCourseDetail } = require('../vv_parsers.cjs');
const { parseClockRange } = require('../src/time.ts');
const ORIGIN = 'https://vorlesungsverzeichnis.unibas.ch';
const DAYS = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
const idOf = url => {
  try {
    const u = new URL(url);
    const id = u.searchParams.get('id');
    return u.origin === ORIGIN && u.pathname.endsWith('/course-directory') && /^\d+$/.test(id) ? id : null;
  } catch { return null; }
};
const headingIdentity = heading => String(heading ?? '').trim().match(/^(\d+)-(\d+)\s*-/);
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
function slots(rows) {
  return new Set(rows.map(row => {
    const clock = parseClockRange(row.time);
    if (!DAYS.has(row.day) || !clock) throw new Error('Unrecognized schedule row');
    return `${row.day} ${clock.from} - ${clock.to} @ ${clean(row.room) || 'see VV'}`;
  }));
}

async function check(courses, synthetic, snapshots, modules, read) {
  const targets = new Map();
  const briefs = modules.flat();
  const sections = new Map();
  for (const { vvId, section } of briefs) {
    if (!/^\d+$/.test(section)) continue;
    const key = String(vvId);
    if (!sections.has(key)) sections.set(key, new Set());
    sections.get(key).add(String(section).padStart(2, '0'));
  }
  const planned = [];
  for (const course of courses) {
    const id = idOf(course.url);
    if (!id || synthetic.has(course.id)) continue;
    const ids = [...new Set([id, ...briefs.filter(row => String(row.code) === String(course.code))
      .map(row => String(row.vvId)).filter(value => /^\d+$/.test(value))])];
    for (const value of ids) targets.set(value, String(course.code));
    planned.push({ course, ids });
  }
  const pending = [...targets];
  const official = new Map();
  const unavailable = [];
  const changes = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; (next = pending.shift());) {
      const [id, code] = next;
      try {
        const live = await read(id);
        const actual = headingIdentity(live?.heading);
        const expected = new Set(sections.get(id));
        const recorded = headingIdentity(snapshots[id]?.heading);
        if (recorded?.[1] === code) expected.add(recorded[2].padStart(2, '0'));
        if (actual?.[1] !== code || expected.size > 1 ||
            (expected.size && !expected.has(actual[2].padStart(2, '0'))) ||
            ![live.frequency, live.lecturers, live.description, live.language, live.exam].some(Boolean)) {
          throw new Error('Unexpected course page');
        }
        if (live.hasRoomSection === false && snapshots[id]?.schedule?.length) throw new Error('Timetable section missing');
        const current = slots(live.schedule);
        official.set(id, current);
        // Keep each VV listing separate here: a sibling with the old
        // time or room must not mask a move in this particular section.
        if (snapshots[id]?.schedule) {
          const previous = slots(snapshots[id].schedule);
          for (const slot of previous) if (!current.has(slot)) changes.push(`VV ${id}: removed ${slot}`);
          for (const slot of current) if (!previous.has(slot)) changes.push(`VV ${id}: added ${slot}`);
        }
      } catch {
        unavailable.push(id);
      }
    }
  }));
  if (!targets.size || unavailable.length) {
    return { status: 'inconclusive', checked: official.size, unavailable: unavailable.sort(), changes: [] };
  }
  for (const { course, ids } of planned) {
    const current = new Set(ids.flatMap(id => [...official.get(id)]));
    // VV's recurring header is not the dated table. A one-off may
    // legitimately have a different time or room. Still check weekly blocks,
    // including bounded ones, against the recurring header.
    const recurring = (course.schedule ?? []).filter(row => !row.from || row.from !== row.until);
    for (const slot of slots(recurring)) {
      if (!slot.endsWith(' @ see VV') && !current.has(slot)) changes.push(`${course.id}: catalogue slot not listed: ${slot}`);
    }
  }
  const unique = [...new Set(changes)].sort();
  return { status: unique.length ? 'drift' : 'clean', checked: official.size, unavailable: [], changes: unique };
}

async function readListing(context, id) {
  const page = await context.newPage();
  try {
    const url = `${ORIGIN}/en/course-directory?id=${id}`;
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 12_000 });
    if (!response?.ok() || idOf(page.url()) !== id) throw new Error('VV unavailable');
    await page.locator('#event table, table#event').first().waitFor({ state: 'attached', timeout: 3_000 });
    const detail = await page.evaluate(parseCourseDetail);
    return { ...detail, hasRoomSection: await page.locator('#room').count() > 0 };
  } finally {
    await page.close();
  }
}

async function main() {
  const { values: { report } } = parseArgs({ options: { report: { type: 'string' } } });
  const catalog = require('../vv_catalog_details.json');
  const manifest = require('../vv_module_manifest.json');
  const policy = require('../coverage_policy.json');
  const snapshots = { ...catalog.details };
  for (const [id, detail] of Object.entries(manifest.details)) {
    snapshots[id] = { ...snapshots[id], ...detail };
  }
  const courses = JSON.parse(fs.readFileSync('src/courses.ts', 'utf8')
    .replace('export const COURSES = ', '').replace(/ as const/g, '').replace(/;\s*$/, ''));
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--disable-http2'] });
  let result;
  try {
    const context = await browser.newContext();
    // Keep the audit confined to the official source and ignore non-page assets.
    await context.route('**/*', route => {
      const request = route.request();
      return new URL(request.url()).origin === ORIGIN && ['document', 'stylesheet'].includes(request.resourceType())
        ? route.continue() : route.abort();
    });
    result = await check(courses, new Set(policy.syntheticIds), snapshots,
      Object.values(manifest.modules), id => readListing(context, id));
  } finally {
    await browser.close();
  }
  if (report) fs.writeFileSync(report, JSON.stringify(result, null, 2) + '\n');
  console.log(`VV: ${result.status}; ${result.checked} listings checked.`);
  if (result.unavailable.length) console.log(`Unavailable listings: ${result.unavailable.join(', ')}`);
  for (const change of result.changes) console.log(change);
  process.exitCode = result.status === 'drift' ? 1 : 0;
}

if (require.main === module) main().catch(error => {
  console.error(`VV audit could not run: ${error.message}`);
  process.exitCode = 2;
});
module.exports = { check, readListing };
