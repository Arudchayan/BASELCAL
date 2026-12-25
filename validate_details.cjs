/**
 * Validate catalog title, CP, lecturer, language, times and rooms
 * against vv_module_manifest.json (offline) or live VV (--live).
 *
 *   npm run validate:details
 *   npm run validate:details:live
 *   node validate_details.cjs --plan   # example outline + student overlay only
 */
const { parseValidationDetail } = require('./vv_parsers.cjs');
const fs = require('fs');
const path = require('path');
// Same parser the timetable, clash detection and ICS export use.
const { parseClockRange } = require('./src/time.ts');
const { campusPlaceForRoom } = require('./src/campusLocations.ts');

const { createPrerequisiteMatcher } = require('./src/prerequisites.ts');

const LIVE = process.argv.includes('--live');
const PLAN_ONLY = process.argv.includes('--plan');
const issues = [];
const warnings = [];
const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => { issues.push(msg); console.log(`  ✗ ${msg}`); };
const warn = (msg) => { warnings.push(msg); console.log(`  ⚠ ${msg}`); };

const policy = JSON.parse(fs.readFileSync('coverage_policy.json', 'utf8'));
const synthetic = new Set(policy.syntheticIds || []);
const preserveCp = new Set(policy.preserveCpIds || []);
const staleWatch = new Set(policy.staleWatchIds || []);

function loadCourses() {
  const source = fs.readFileSync('src/courses.ts', 'utf8');
  return JSON.parse(source.replace('export const COURSES = ', '').replace(/ as const/g, '').replace(/;\s*$/, ''));
}

function vvIdFromUrl(url) {
  const match = String(url || '').match(/[?&]id=(\d+)/);
  return match ? match[1] : null;
}

function firstLecturer(value) {
  return value?.split('\n')[0].split(' (')[0].trim() || '';
}

function normTime(value) {
  return String(value || '')
    .replace(/\./g, ':')
    .replace(/\s*[-–—]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normRoom(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function sessionKey(session) {
  return `${session.day || ''}|${normTime(session.time)}|${normRoom(session.room)}`;
}

function sessionLabel(session) {
  return `${session.day} ${normTime(session.time)} @ ${normRoom(session.room)}`;
}

function refId(item) {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object' && typeof item.id === 'string') return item.id;
  return '';
}

function loadPlanIds() {
  const ids = new Set();
  if (fs.existsSync('src/examplePlan.json')) {
    const example = JSON.parse(fs.readFileSync('src/examplePlan.json', 'utf8'));
    for (const list of Object.values(example.plan || {})) {
      for (const item of list || []) ids.add(refId(item));
    }
  }
  const localPath = path.join('config', 'student.local.json');
  if (fs.existsSync(localPath)) {
    const local = JSON.parse(fs.readFileSync(localPath, 'utf8'));
    for (const list of Object.values(local.plan || {})) {
      for (const item of list || []) ids.add(refId(item));
    }
  }
  if (process.env.STUDENT_CONFIG) {
    try {
      const env = JSON.parse(process.env.STUDENT_CONFIG);
      for (const list of Object.values(env.plan || {})) {
        for (const item of list || []) ids.add(refId(item));
      }
    } catch {
      warn('STUDENT_CONFIG is not valid JSON — ignored for --plan filter');
    }
  }
  ids.delete('');
  return ids;
}

// Some planner rows represent one credit-bearing lecture plus its linked practical.
const linkedVvSessions = new Map([
  ['306384', ['306385']],
  ['306398', ['306399']],
  ['302802', ['302803']],
  ['301991', ['305500']],
  ['306402', ['306403']],
  ['306983', ['306984']],
  ['306915', ['306916']],
]);

function collectOfficialSessions(code, vvId, manifest) {
  const entries = Object.values(manifest.modules || {})
    .flat()
    .filter((entry) => entry.code === code || entry.vvId === vvId);
  const sessions = [];
  const seen = new Set();
  // A refreshed catalogue entry can link a newer published offering than the
  // term represented by the module index. Check both source records if stored.
  for (const id of new Set([...entries.map((entry) => entry.vvId), vvId, ...(linkedVvSessions.get(vvId) || [])].filter(Boolean))) {
    for (const session of manifest.details?.[id]?.schedule || []) {
      const key = sessionKey(session);
      if (seen.has(key)) continue;
      seen.add(key);
      sessions.push(session);
    }
  }
  return sessions;
}

function officialForCourse(course, manifest) {
  const vvId = vvIdFromUrl(course.url);
  const entries = Object.values(manifest.modules || {})
    .flat()
    .filter((entry) => entry.code === course.code || entry.vvId === vvId);
  const primary = entries.find((entry) => entry.vvId === vvId) || entries[0];
  const detail = (vvId && manifest.details?.[vvId]) || (primary && manifest.details?.[primary.vvId]) || null;
  return {
    vvId,
    primary,
    detail,
    sessions: collectOfficialSessions(course.code, vvId, manifest),
  };
}

async function fetchLiveDetails(vvIds) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--disable-http2'] });
  const page = await browser.newPage();
  const details = {};
  for (const vvId of vvIds) {
    await page.goto(`https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=${vvId}`, {
      waitUntil: 'networkidle',
      timeout: 60000,
    });
    details[vvId] = await page.evaluate(parseValidationDetail);
    console.log(`  · live ${vvId}`);
  }
  await browser.close();
  return details;
}

(async () => {
  console.log('=== COURSE DETAIL VALIDATION ===\n');
  if (!fs.existsSync('vv_module_manifest.json')) {
    fail('vv_module_manifest.json is missing — run npm run audit:modules');
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync('vv_module_manifest.json', 'utf8'));
  const manifestLabel = manifest.periodLabel || manifest.period || 'current term';
  if (fs.existsSync('vv_catalog_details.json')) {
    const catalogSnap = JSON.parse(fs.readFileSync('vv_catalog_details.json', 'utf8'));
    manifest.details = { ...(catalogSnap.details || {}), ...(manifest.details || {}) };
    pass(`Catalog detail snapshot ${String(catalogSnap.fetchedAt || '').slice(0, 10)} (${catalogSnap.ok || 0} pages)`);
  }
  // Supplemental section-specific timetable evidence for the public example.
  // Do not alter the broad module/detail snapshot's coverage stamp.
  const exampleEvidence = JSON.parse(fs.readFileSync('vv_example_review.json', 'utf8'));
  for (const course of Object.values(exampleEvidence.courses)) {
    for (const section of course.sections) {
      if (section.schedule && !manifest.details?.[section.id]) {
        manifest.details = { ...manifest.details, [section.id]: { schedule: section.schedule } };
      }
    }
  }
  const courses = loadCourses();
  const matchPrerequisites = createPrerequisiteMatcher(courses);
  const withText = courses.filter(course => course.prerequisites?.trim());
  const unmatched = withText.filter(course => matchPrerequisites(course).length === 0);
  console.log(`  Prerequisite coverage (informational): ${unmatched.length}/${withText.length} texts contain no unambiguous catalogue reference.`);

  // Every catalogue session time must parse with the shared clock-range
  // parser, or the app would silently drop it from the timetable, clash
  // checks and ICS export.
  const badTimes = courses.flatMap((course) =>
    (course.schedule || [])
      .filter((session) => !parseClockRange(session.time))
      .map((session) => `${course.id} ${session.day} "${session.time}"`),
  );
  if (badTimes.length) fail(`Unparseable session time(s): ${badTimes.join('; ')}`);
  else pass('All catalogue session times are valid clock ranges');
  const planIds = PLAN_ONLY ? loadPlanIds() : null;
  const targets = courses.filter((course) => {
    if (synthetic.has(course.id)) return false;
    if (PLAN_ONLY && planIds.size && !planIds.has(course.id)) return false;
    return true;
  });

  pass(`Manifest ${manifestLabel} fetched ${String(manifest.fetchedAt || '').slice(0, 10)}`);
  console.log(`  Checking ${targets.length} catalog courses${PLAN_ONLY ? ' (plan/example only)' : ''}${LIVE ? ' against live VV' : ' against saved manifest'}`);

  if (LIVE) {
    const vvIds = [...new Set(targets.flatMap((course) => {
      const id = vvIdFromUrl(course.url);
      return id ? [id, ...(linkedVvSessions.get(id) || [])] : [];
    }))];
    const live = await fetchLiveDetails(vvIds);
    manifest.details = { ...manifest.details, ...live };
  }

  let compared = 0;
  let scheduled = 0;
  let noOfficial = 0;

  for (const course of targets) {
    const official = officialForCourse(course, manifest);
    if (!official.primary && !official.detail) {
      noOfficial += 1;
      if (PLAN_ONLY && !staleWatch.has(course.id) && course.type !== 'Admission') {
        warn(`${course.id}: planned course has no ${manifestLabel} VV snapshot - treat times/rooms as provisional`);
      }
      continue;
    }
    compared += 1;

    if (official.primary && course.title !== official.primary.title) {
      fail(`${course.id} title "${course.title}" != VV "${official.primary.title}"`);
    }
    if (official.primary && !preserveCp.has(course.id) && course.cp !== official.primary.cp) {
      fail(`${course.id} CP ${course.cp} != VV ${official.primary.cp}`);
    }
    if (official.detail?.language && course.lang && course.lang !== official.detail.language) {
      warn(`${course.id} language "${course.lang}" vs VV "${official.detail.language}"`);
    }
    const vvLecturer = firstLecturer(official.detail?.lecturers);
    if (vvLecturer && course.lecturer && course.lecturer !== vvLecturer && !course.lecturer.startsWith(vvLecturer.split(' ')[0])) {
      warn(`${course.id} lecturer "${course.lecturer}" vs VV "${vvLecturer}"`);
    }

    const catalogSessions = course.schedule || [];
    const officialSessions = official.sessions || [];
    const officialKeys = new Set(officialSessions.map(sessionKey));
    const catalogKeys = new Set(catalogSessions.map(sessionKey));

    if (catalogSessions.length) scheduled += 1;

    const missing = catalogSessions.filter((session) => !officialKeys.has(sessionKey(session)));
    if (missing.length) {
      fail(
        `${course.id} has ${missing.length} catalog slot(s) not in VV: ${missing.map(sessionLabel).join('; ')}`,
      );
    }

    const extra = officialSessions.filter((session) => !catalogKeys.has(sessionKey(session)));
    if (extra.length && catalogSessions.length) {
      warn(
        `${course.id} VV has ${extra.length} extra slot(s) not in catalog (other groups?): ${extra.slice(0, 3).map(sessionLabel).join('; ')}${extra.length > 3 ? '…' : ''}`,
      );
    }

    if (!catalogSessions.length && officialSessions.length && course.type !== 'Admission') {
      const contract = /learning contract/i.test(course.when || '');
      if (!contract && !staleWatch.has(course.id)) {
        fail(`${course.id} has no catalog schedule but VV lists ${officialSessions.length} slot(s)`);
      }
    }
  }

  pass(`Compared ${compared} courses with official VV snapshots`);
  pass(`${scheduled} of those have catalog timetable slots`);
  const unmapped = targets.flatMap(course => course.schedule || [])
    .filter(session => !campusPlaceForRoom(session.room ?? '')).length;
  console.log(`  ${unmapped} catalog schedule slots have no mapped campus coordinates (no transfer estimate).`);

  if (noOfficial && PLAN_ONLY) {
    warn(`${noOfficial} planned courses have no ${manifestLabel} module-tree snapshot`);
  } else if (noOfficial) {
    pass(`${noOfficial} other catalog courses are outside the current ${manifestLabel} module tree (spring/irregular/admission)`);
  }

  const fallCodes = new Set(
    Object.values(manifest.modules || {}).flat().map((entry) => entry.code).filter(Boolean),
  );
  const catalogCodes = new Set(courses.map((course) => course.code));
  const missingCodes = [...fallCodes].filter((code) => !catalogCodes.has(code));
  if (missingCodes.length) fail(`${manifestLabel} module-tree codes missing from catalog: ${missingCodes.join(', ')}`);
  else pass(`All ${fallCodes.size} ${manifestLabel} module-tree course codes are in the catalog`);

  console.log('\n=== SUMMARY ===');
  console.log(`Errors: ${issues.length}`);
  console.log(`Warnings: ${warnings.length}`);
  if (issues.length) {
    issues.forEach((item) => console.log(`  ERROR: ${item}`));
    process.exit(1);
  }
  console.log('\nCourse time/location/detail checks passed.');
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
