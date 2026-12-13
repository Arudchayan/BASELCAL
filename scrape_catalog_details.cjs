/**
 * Refresh title/CP/lecturer/exam/language/schedule for every catalog course
 * that has a VV detail id. Skips synthetic learning-contract / thesis rows.
 *
 *   npm run audit:catalog     # write vv_catalog_details.json
 *   npm run refresh:catalog   # also apply into src/courses.ts
 */
const { parseCourseDetail } = require('./vv_parsers.cjs');
const { parseClockRange } = require('./src/time.ts');
const { chromium } = require('playwright');
const fs = require('fs');

const policy = JSON.parse(fs.readFileSync('coverage_policy.json', 'utf8'));
const synthetic = new Set(policy.syntheticIds || []);
const APPLY = process.argv.includes('--apply');
const SCHEDULE_DAYS = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);

function loadCourses() {
  const source = fs.readFileSync('src/courses.ts', 'utf8');
  return JSON.parse(source.replace('export const COURSES = ', '').replace(/;\s*$/, ''));
}

function vvIdFromUrl(url) {
  return String(url || '').match(/[?&]id=(\d+)/)?.[1] || null;
}

function firstLecturer(value) {
  return value?.split('\n')[0].split(' (')[0].trim() || null;
}

function normTime(value) {
  return String(value || '')
    .replace(/\./g, ':')
    .replace(/\s*[-–—]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sessionKey(session) {
  return `${session.day || ''}|${normTime(session.time)}|${String(session.room || '').replace(/\s+/g, ' ').trim()}`;
}

function catalogSessionsAreSelectedGroup(catalog, official) {
  if (!catalog?.length || !official?.length) return false;
  const officialKeys = new Set(official.map(sessionKey));
  return catalog.every((session) => officialKeys.has(sessionKey(session)));
}

async function fetchCourseDetail(page, vvId) {
  await page.goto(`https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=${vvId}`, {
    waitUntil: 'networkidle',
    timeout: 60000,
  });
  return page.evaluate(parseCourseDetail);
}

function assertRefreshSafe(targets, detailsById) {
  const unsafe = targets.filter(({ course, vvId }) => {
    const detail = detailsById[vvId];
    return !detail || detail.error
      || detail.heading?.match(/^([0-9]+)-[0-9]+\s*-/)?.[1] !== String(course.code)
      || (![detail.frequency, detail.lecturers, detail.description, detail.prerequisites,
        detail.language, detail.exam].some(Boolean) && !detail.schedule?.length);
  });
  if (unsafe.length) {
    const ids = [...new Set(unsafe.map(({ vvId }) => vvId))];
    throw new Error(`Refusing to refresh src/courses.ts: missing or unrecognized VV details for ${ids.join(', ')}`);
  }
  for (const { vvId } of targets) {
    for (const session of detailsById[vvId].schedule || []) {
      if (!SCHEDULE_DAYS.has(session.day) || !parseClockRange(session.time)) {
        throw new Error(`Refusing to refresh src/courses.ts: VV ${vvId} has an invalid session (${session.day || 'no day'}, ${JSON.stringify(session.time)})`);
      }
    }
  }
}

function applyDetails(courses, detailsById) {
  let updated = 0;
  let keptGroup = 0;
  let keptRoom = 0;
  let keptDated = 0;
  for (const course of courses) {
    const vvId = vvIdFromUrl(course.url);
    const detail = vvId && detailsById[vvId];
    if (!detail || detail.error) continue;

    if (detail.frequency) course.when = detail.frequency;
    if (detail.language) course.lang = detail.language;
    if (detail.description) course.description = detail.description;
    if (detail.prerequisites) course.prerequisites = detail.prerequisites;
    if (detail.exam && !/XX\.XX\.XXXX/i.test(detail.exam)) course.exam = detail.exam;
    if (firstLecturer(detail.lecturers)) course.lecturer = firstLecturer(detail.lecturers);

    const official = (detail.schedule || []).map((session) => {
      const { from, to } = parseClockRange(session.time); // Validated before any apply.
      return { ...session, time: `${from} - ${to}` };
    });
    const catalog = course.schedule || [];
    if (official.length) {
      // The parser uses "see VV" for an empty room cell. Do not replace a
      // known room with that placeholder for the same time slot.
      const losesRoom = official.some((next) => next.room === 'see VV' && catalog.some((previous) =>
        previous.day === next.day && normTime(previous.time) === normTime(next.time)
        && previous.room?.trim() && previous.room.trim() !== 'see VV'));
      // VV's recurring table has no dates. A match on weekday, time and
      // room cannot confirm that excluded weeks should be restored.
      if (catalog.some((session) => session.from || session.until || session.to)) {
        keptDated += 1;
        console.log(`Kept dated schedule for ${course.id} (VV ${vvId}); recurring rows have no dates`);
      } else if (losesRoom) {
        keptRoom += 1;
      } else if (catalog.length && catalogSessionsAreSelectedGroup(catalog, official) && catalog.length < official.length) {
        keptGroup += 1;
      } else {
        course.schedule = official;
      }
    }
    updated += 1;
  }
  return { updated, keptGroup, keptRoom, keptDated };
}

(async () => {
  const courses = loadCourses();
  const targets = courses
    .map((course) => ({ course, vvId: vvIdFromUrl(course.url) }))
    .filter(({ course, vvId }) => vvId && !synthetic.has(course.id));

  console.log(`Fetching ${targets.length} VV detail pages…`);
  const browser = await chromium.launch({ headless: true, args: ['--disable-http2'] });
  const page = await browser.newPage();
  const detailsById = {};
  let ok = 0;
  let failed = 0;

  for (const { vvId } of targets) {
    try {
      detailsById[vvId] = await fetchCourseDetail(page, vvId);
      ok += 1;
      process.stdout.write('.');
    } catch (error) {
      detailsById[vvId] = { error: String(error.message || error) };
      failed += 1;
      process.stdout.write('x');
    }
  }
  process.stdout.write('\n');
  await browser.close();

  const snapshot = {
    version: 1,
    fetchedAt: new Date().toISOString(),
    source: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory',
    count: targets.length,
    ok,
    failed,
    details: detailsById,
  };
  fs.writeFileSync('vv_catalog_details.json', `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Wrote vv_catalog_details.json (${ok} ok, ${failed} failed)`);

  if (APPLY) {
    assertRefreshSafe(targets, detailsById);
    const { updated, keptGroup, keptRoom, keptDated } = applyDetails(courses, detailsById);
    fs.writeFileSync('src/courses.ts', `export const COURSES = ${JSON.stringify(courses, null, 2)};\n`);
    console.log(`Applied live details to ${updated} catalog courses (kept ${keptGroup} selected practical group(s))`);
    if (keptDated) console.log(`Preserved ${keptDated} dated schedule(s)`);
    if (keptRoom) console.log(`Kept ${keptRoom} schedule(s) where VV did not provide a previously known room`);
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
