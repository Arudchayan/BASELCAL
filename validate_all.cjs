/**
 * Independent validation suite — run: npm run validate
 * Exit 0 = all checks pass. Exit 1 = failures found.
 *
 * Official targets (Uni Basel MSc Data Science 2026):
 *   Admission default 0, foundations min 18×3 and min 64 sum,
 *   electives exact 20, thesis exact 36, MSc exact 120.
 *   Admission (Auflagen) is student-specific; the public example outline is Master's-only.
 *
 * Rules mirror: source of truth is degrees/data-science/rules.json (pack + UI labels).
 * degree_rules.json mirrors pack targets for this Node script; keep targets in sync.
 */
const fs = require('fs');

// Plan step 52: clash + load-cap logic is imported from src/ — single source,
// same code the UI runs. Requires Node ≥22.18 (type stripping; both modules
// have type-only imports which are erased, so no build step is needed).
const { findConflicts } = require('./src/conflicts.ts');
const { SEM_LOAD_MAX } = require('./src/offering.ts');

const issues = [];
const warnings = [];
const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => { issues.push(msg); console.log(`  ✗ ${msg}`); };
const warn = (msg) => { warnings.push(msg); console.log(`  ⚠ ${msg}`); };

const coursesCode = fs.readFileSync('src/courses.ts', 'utf8');
const courses = JSON.parse(coursesCode.replace('export const COURSES = ', '').replace(/ as const/g, '').replace(/;\s*$/, ''));
const appTsx = fs.readFileSync('src/App.tsx', 'utf8');
const plannerHeaderTsx = fs.readFileSync('src/PlannerHeader.tsx', 'utf8');
const semesterBoardTsx = fs.readFileSync('src/SemesterBoard.tsx', 'utf8');
const plannerViewSource = [
  appTsx, plannerHeaderTsx, semesterBoardTsx,
  fs.readFileSync('src/CataloguePanel.tsx', 'utf8'),
  fs.readFileSync('src/usePlannerController.ts', 'utf8'),
].join('\n');
const typesTs = fs.readFileSync('src/types.ts', 'utf8');
const degreeRules = fs.readFileSync('src/degreeRules.ts', 'utf8');
const agentMd = fs.readFileSync('agent.md', 'utf8');
const degreeRulesJson = JSON.parse(fs.readFileSync('degree_rules.json', 'utf8'));
const packRulesJson = JSON.parse(fs.readFileSync('degrees/data-science/rules.json', 'utf8'));
const coveragePolicy = JSON.parse(fs.readFileSync('coverage_policy.json', 'utf8'));
const examplePlan = JSON.parse(fs.readFileSync('src/examplePlan.json', 'utf8'));

const PRESET = examplePlan.plan;
const PRESET_ALLOCATIONS = examplePlan.allocations || {};

const OFFICIAL = {
  admission: degreeRulesJson.admission.target,
  math: degreeRulesJson.math.target,
  ml: degreeRulesJson.ml.target,
  sys: degreeRulesJson.systems.target,
  foundationsSum: degreeRulesJson.foundationsSum.target,
  electives: degreeRulesJson.electives.target,
  thesis: degreeRulesJson.thesis.target,
  mscTotal: degreeRulesJson.mscTotal.target,
  grandTotal: degreeRulesJson.grandTotal.target,
  modules: {
    admission: degreeRulesJson.admission.module,
    math: degreeRulesJson.math.module,
    ml: degreeRulesJson.ml.module,
    systems: degreeRulesJson.systems.module,
    electives: degreeRulesJson.electives.module,
    thesis: degreeRulesJson.thesis.module,
  },
};

console.log('=== BASELCAL VALIDATION ===\n');

const semesterCalendar = JSON.parse(fs.readFileSync('degrees/semesters.json', 'utf8'));
const { parseIsoDate, toIsoDate } = require('./src/scheduleDates.ts');
const officialSemesterSource = 'https://www.unibas.ch/en/Studies/In-My-Studies/Dates-Events/Semester-Dates.html';
const periods = Object.entries(semesterCalendar.periods ?? {});
const validDate = (value) => typeof value === 'string' && parseIsoDate(value) && toIsoDate(parseIsoDate(value)) === value;
if (!periods.length || semesterCalendar.officialSource !== officialSemesterSource) fail('Published periods need the official University of Basel semester dates source');
for (const [term, dates] of periods) {
  if (!/^(fall|spring)-20\d{2}$/.test(term) || !Array.isArray(dates) || dates.length !== 2 ||
    !dates.every(validDate) || !dates.every(date => date.startsWith(term.slice(-4) + '-')) || dates[0] > dates[1]) {
    fail(`Invalid teaching period: ${term}`);
  }
}
if (!issues.length) pass(`${periods.length} teaching periods have valid dates and an official source; unpublished periods have no date rows`);

console.log('CHECK 1: Catalog structure');
const ids = courses.map(c => c.id);
const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
if (dupIds.length) fail(`Duplicate IDs: ${dupIds.join(', ')}`);
else pass(`${courses.length} courses, all unique IDs`);

['id','code','title','cp','module','when','type'].forEach(field => {
  const missing = courses.filter(c => !c[field] && c[field] !== 0);
  if (missing.length) fail(`${missing.length} courses missing "${field}"`);
});
if (!issues.some(i => i.includes('missing'))) pass('All required fields present');

const expectedCrossListings = {
  '12246': ['Mathematical Foundations', 'Electives in Data Science'],
  '19300': ['Mathematical Foundations', 'Electives in Data Science'],
  '77777': ['Mathematical Foundations', 'Electives in Data Science'],
  '45401': ['Machine Learning Foundations', 'Electives in Data Science'],
  '60876': ['Machine Learning Foundations', 'Electives in Data Science'],
  '66937': ['Machine Learning Foundations', 'Electives in Data Science'],
  '67343': ['Machine Learning Foundations', 'Electives in Data Science'],
  '15731': ['Systems Foundations', 'Electives in Data Science'],
  '67924': ['Systems Foundations', 'Electives in Data Science'],
  '80946': ['Machine Learning Foundations', 'Electives in Data Science'],
  '80986': ['Machine Learning Foundations', 'Electives in Data Science'],
};

const EXAMPLE_ADMISSION = examplePlan.admissionTarget ?? 0;
const EXPECTED_PRESET_IDS = examplePlan.plan;
for (const [code, modules] of Object.entries(expectedCrossListings)) {
  const course = courses.find((c) => c.code === code);
  if (!course || JSON.stringify(course.eligibleModules) !== JSON.stringify(modules)) {
    fail(`${code} eligibleModules does not match the validated cross-listing`);
  }
}
if (!issues.some((i) => i.includes('eligibleModules'))) pass(`All ${Object.keys(expectedCrossListings).length} validated cross-listings expose both eligible modules`);

for (const prefix of ['ML', 'S', 'E']) {
  const variants = [courses.find((c) => c.id === `${prefix}-PROJ6`), courses.find((c) => c.id === `${prefix}-PROJ12`)];
  if (variants.some((c) => !c) || variants.map((c) => c.cp).join(',') !== '6,12' || variants[0]?.projectVariantGroup !== variants[1]?.projectVariantGroup) {
    fail(`${prefix} learning-contract project must expose mutually grouped 6/12 CP variants`);
  }
}
if (!issues.some((i) => i.includes('project must'))) pass('ML, Systems, and Data Science projects expose grouped 6/12 CP variants');

const inverseProblems = courses.find((c) => c.id === 'ML-67343');
if (inverseProblems?.title !== 'Inverse Problems: Computational Aspects and Machine Learning') fail('ML-67343 title is not canonical');
else pass('ML-67343 canonical title present');

console.log('\nCHECK 2: Admission catalog (typical Auflagen set, not a universal requirement)');
const adm = courses.filter(c => c.type === 'Admission');
const admCp = adm.reduce((s, c) => s + c.cp, 0);
if (admCp !== 28) fail(`Admission catalog total ${admCp} != 28`);
else pass(`Admission catalog = ${admCp} CP (${adm.length} courses) — typical package, student target is configurable`);

const analysisCp = adm.filter(c => /analysis/i.test(c.title)).reduce((s,c)=>s+c.cp,0);
const algoCp = adm.filter(c => /algorithm|data structure/i.test(c.title)).reduce((s,c)=>s+c.cp,0);
const sciCp = adm.filter(c => /scientific computing/i.test(c.title)).reduce((s,c)=>s+c.cp,0);
if (analysisCp + algoCp + sciCp !== 28) fail(`Admission sub-groups sum ${analysisCp}+${algoCp}+${sciCp} != 28`);
else pass(`Admission breakdown: Analysis=${analysisCp}, Algorithms=${algoCp}, SciComp=${sciCp}`);

if (!agentMd.includes('student-specific') && !agentMd.includes('Auflagen')) warn('agent.md may not state that admission is student-specific');

console.log('\nCHECK 3: Public example outline arithmetic and cohort requirements');
const presetIds = Object.values(PRESET).flat();
const preset = presetIds.map(id => courses.find(c => c.id === id));
const missingPreset = presetIds.filter((id, i) => !preset[i]);
if (missingPreset.length) fail(`Preset missing IDs: ${missingPreset.join(', ')}`);
else pass('All preset IDs exist in catalog');
for (const [id, module] of [['M-66096', OFFICIAL.modules.math], ['ML-17165', OFFICIAL.modules.ml], ['S-45402', OFFICIAL.modules.systems]]) {
  const course = preset.find(c => c?.id === id);
  if (!course || (PRESET_ALLOCATIONS[id] || course.module) !== module) fail(`Example missing required course ${id} in ${module}`);
  else pass(`Example includes required course ${id}`);
}
if (PRESET.s3.includes('T-PREP') && PRESET.s4.includes('T-THESIS')) pass('Example plans thesis preparation before thesis');
else fail('Example must plan thesis preparation before thesis work');

if (!typesTs.includes('EXAMPLE_PLAN_IDS')) fail('types.ts must export EXAMPLE_PLAN_IDS from examplePlan.json');
else pass('types.ts wires the public example outline');
for (const sem of Object.keys(EXPECTED_PRESET_IDS)) {
  if (JSON.stringify(PRESET[sem]) !== JSON.stringify(EXPECTED_PRESET_IDS[sem])) {
    fail(`${sem.toUpperCase()} example outline is internally inconsistent`);
  } else pass(`${sem.toUpperCase()} example outline IDs present`);
}

const sumMod = (mod) => preset.filter(c => c && (PRESET_ALLOCATIONS[c.id] || c.module) === mod).reduce((s,c)=>s+c.cp,0);
const stats = {
  admission: sumMod(OFFICIAL.modules.admission),
  math: sumMod(OFFICIAL.modules.math),
  ml: sumMod(OFFICIAL.modules.ml),
  sys: sumMod(OFFICIAL.modules.systems),
  electives: sumMod(OFFICIAL.modules.electives),
  thesis: sumMod(OFFICIAL.modules.thesis),
};
stats.mscTotal = preset.filter(c => c && c.type !== 'Admission').reduce((s,c)=>s+c.cp,0);
stats.grandTotal = preset.reduce((s,c)=>s+(c?.cp||0),0);
stats.foundationsSum = stats.math + stats.ml + stats.sys;

const semCp = {};
Object.entries(PRESET).forEach(([sem, idsList]) => {
  semCp[sem] = idsList.reduce((s, id) => s + (courses.find(c=>c.id===id)?.cp||0), 0);
});
console.log(`  Semesters: S1=${semCp.s1} S2=${semCp.s2} S3=${semCp.s3} S4=${semCp.s4}`);

if (stats.admission !== EXAMPLE_ADMISSION) fail(`Example admission ${stats.admission} != ${EXAMPLE_ADMISSION}`);
else pass(`Example admission = ${stats.admission} (configurable; sample uses ${EXAMPLE_ADMISSION})`);
if (stats.math < OFFICIAL.math) fail(`Example math ${stats.math} < official min ${OFFICIAL.math}`);
else pass(`Example math = ${stats.math} (official min ${OFFICIAL.math})`);
if (stats.ml < OFFICIAL.ml) fail(`Example ml ${stats.ml} < official min ${OFFICIAL.ml}`);
else pass(`Example ml = ${stats.ml} (official min ${OFFICIAL.ml})`);
if (stats.sys < OFFICIAL.sys) fail(`Example systems ${stats.sys} < official min ${OFFICIAL.sys}`);
else pass(`Example systems = ${stats.sys} (official min ${OFFICIAL.sys})`);
if (stats.foundationsSum < OFFICIAL.foundationsSum) fail(`Example foundations ${stats.foundationsSum} < official min ${OFFICIAL.foundationsSum}`);
else pass(`Example foundations = ${stats.foundationsSum} (official min ${OFFICIAL.foundationsSum})`);
if (stats.electives !== OFFICIAL.electives) fail(`Example electives ${stats.electives} != exact ${OFFICIAL.electives}`);
else pass(`Example electives = ${stats.electives}`);
if (stats.thesis !== OFFICIAL.thesis) fail(`Example thesis ${stats.thesis} != exact ${OFFICIAL.thesis}`);
else pass(`Example thesis = ${stats.thesis}`);
if (stats.mscTotal !== OFFICIAL.mscTotal) fail(`Example MSc total ${stats.mscTotal} != official ${OFFICIAL.mscTotal}`);
else pass(`Example MSc total = ${stats.mscTotal}`);
const expectedGrand = OFFICIAL.mscTotal + EXAMPLE_ADMISSION;
if (stats.grandTotal !== expectedGrand) fail(`Example grand total ${stats.grandTotal} != ${expectedGrand}`);
else pass(`Example grand total = ${stats.grandTotal} (120 MSc + ${EXAMPLE_ADMISSION} admission)`);

const excludedFromExample = ['ML-67343', 'S-17164', 'S-15729', 'S-67923', 'ML-45366', 'ML-PROJ6', 'E-28420', 'E-58920', 'E-49935'];
const retainedExcluded = excludedFromExample.filter((id) => presetIds.includes(id));
if (retainedExcluded.length) fail(`Example outline retains excluded course(s): ${retainedExcluded.join(', ')}`);
else pass('Example outline excludes Inverse Problems, disputed HPC/DIS, Continuous Optimization, Machine Intelligence, ML Project, Medical Imaging, Causal Inference, and Applied Statistics Using R');

for (const [id, module] of Object.entries(PRESET_ALLOCATIONS)) {
  const course = courses.find((c) => c.id === id);
  const eligible = course?.eligibleModules || [course?.module];
  if (!presetIds.includes(id)) {
    fail(`Preset allocation for ${id} is unused`);
  } else if (!eligible.includes(module)) {
    fail(`${id} preset allocation ${module} is not an eligible module`);
  } else {
    pass(`${id} preset allocation credits CP to ${module}`);
  }
}
if (!Object.keys(PRESET_ALLOCATIONS).length) pass('Example outline needs no cross-list allocations');

const taughtCp = (idsList) => idsList
  .map((id) => courses.find((c) => c.id === id))
  .filter((c) => c && c.type !== 'Admission' && c.module !== OFFICIAL.modules.thesis)
  .reduce((sum, c) => sum + c.cp, 0);
const taughtBeforeS4 = taughtCp([...PRESET.s1, ...PRESET.s2, ...PRESET.s3]);
const remainingTaughtInS4 = taughtCp(PRESET.s4);
if (taughtBeforeS4 < 76) {
  fail(`Thesis start gate has ${taughtBeforeS4} taught-module CP before S4; expected at least 76`);
} else pass(`Thesis start planning path: ${taughtBeforeS4} taught-module CP before S4 (minimum 76)`);
if (taughtBeforeS4 + remainingTaughtInS4 !== 84) {
  fail(`Thesis presentation path is ${taughtBeforeS4}+${remainingTaughtInS4}; expected 84 taught-module CP`);
} else pass(`Taught-module CP ${taughtBeforeS4}+${remainingTaughtInS4}=84 before presentation`);

const admissionInExample = preset.filter((c) => c && c.type === 'Admission');
if (admissionInExample.length) {
  fail(`Public example outline includes admission/Auflagen course(s): ${admissionInExample.map((c) => c.id).join(', ')}`);
} else pass('Example outline is Master’s courses only (no Auflagen)');

const exampleS1Cp = PRESET.s1.reduce(
  (sum, id) => sum + (courses.find((course) => course.id === id)?.cp || 0),
  0,
);
if (exampleS1Cp > SEM_LOAD_MAX.s1) fail(`Example S1 load ${exampleS1Cp} CP exceeds ${SEM_LOAD_MAX.s1}`);
else pass(`Example S1 is a schedulable ${PRESET.s1.length}-course / ${exampleS1Cp} CP fall semester`);

// The five teaching bundles' published-date row counts, not calendar events.
// Reviewed exports separately omit closures and unpublished/undated slots.
const exampleEvidence = JSON.parse(fs.readFileSync('vv_example_review.json', 'utf8'));
for (const [id, source] of Object.entries(exampleEvidence.courses)) {
  const course = courses.find(c => c.id === id);
  const expected = source.sections.reduce((n, section) => n + section.scheduledRows, 0);
  let count = 0;
  for (const slot of course?.schedule || []) {
    const start = parseIsoDate(slot.from), end = parseIsoDate(slot.until);
    if (!start || !end || start > end) { fail(`${id}: undated/invalid teaching block`); continue; }
    const weekday = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(slot.day);
    for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) if (day.getDay() === weekday) count++;
  }
  if (course?.cp !== source.cp || count !== expected) fail(`${id}: published rows ${count}/${expected} or credit mismatch`);
  else pass(`${id}: ${count} published teaching rows`);
}

console.log('\nCHECK 4: Truth layer present');
if (!degreeRules.includes('DEGREE_RULES') || !degreeRules.includes('evaluatePlan')) fail('degreeRules.ts missing DEGREE_RULES/evaluatePlan');
else pass('degreeRules.ts exports DEGREE_RULES + evaluatePlan');
if (!degreeRules.includes('degree_rules.json')) fail('degreeRules.ts must import degree_rules.json');
else pass('degreeRules.ts loads degree_rules.json');

// Pack `degrees/data-science/rules.json` is the only rules SoT. Root
// `degree_rules.json` is a targets-only mirror for this script. Parity FAILs
// on missing keys and extra keys in both directions.
function checkMirrorParity(pack, mirror, reportFail) {
  for (const [key, packRule] of Object.entries(pack)) {
    const mirrorRule = mirror[key];
    if (!mirrorRule) {
      reportFail(`degree_rules.json missing mirror key "${key}" from degrees/data-science/rules.json`);
      continue;
    }
    if (mirrorRule.target !== packRule.target) {
      reportFail(`degree_rules.json target for "${key}" (${mirrorRule.target}) ≠ pack (${packRule.target})`);
    }
    if (mirrorRule.kind !== packRule.kind) {
      reportFail(`degree_rules.json kind for "${key}" (${mirrorRule.kind}) ≠ pack (${packRule.kind})`);
    }
    if (packRule.module !== undefined && mirrorRule.module !== packRule.module) {
      reportFail(`degree_rules.json module for "${key}" (${mirrorRule.module}) ≠ pack (${packRule.module})`);
    }
  }
  for (const key of Object.keys(mirror)) {
    if (!pack[key]) {
      reportFail(`degree_rules.json has extra key "${key}" with no rule in degrees/data-science/rules.json`);
    }
  }
}

const parityBefore = issues.length;
checkMirrorParity(packRulesJson, degreeRulesJson, fail);
if (issues.length === parityBefore) {
  pass('degree_rules.json target/kind/module mirror degrees/data-science/rules.json (missing + extra keys both fail)');
}

const extraFails = [];
checkMirrorParity(packRulesJson, { ...degreeRulesJson, __phantom__: { target: 0, kind: 'min' } }, (msg) => extraFails.push(msg));
if (!extraFails.some((msg) => msg.includes('extra key "__phantom__"'))) {
  fail('parity check must FAIL extra keys in degree_rules.json');
} else {
  pass('parity check FAILs extra keys in degree_rules.json');
}

const missingFails = [];
checkMirrorParity(
  { ...packRulesJson, __must_exist__: { target: 1, kind: 'min' } },
  degreeRulesJson,
  (msg) => missingFails.push(msg),
);
if (!missingFails.some((msg) => msg.includes('missing mirror key "__must_exist__"'))) {
  fail('parity check must FAIL missing keys from degree_rules.json');
} else {
  pass('parity check FAILs missing keys in degree_rules.json');
}
if (!appTsx.includes('<SemesterBoard ') || !semesterBoardTsx.includes('<ProgressPanel ')) {
  fail('App does not use evaluation layer');
} else pass('App wired to SemesterBoard / ProgressPanel / evaluation');
if (plannerViewSource.includes('AI Curriculum Advisor') || plannerViewSource.includes('AI Summary')) fail('Fake AI branding still present in planner sources');
else pass('No fake AI branding in planner sources');
const mountsPlannerHeader = appTsx.includes('<PlannerHeader ');
if (!mountsPlannerHeader || (!plannerHeaderTsx.includes('{PLAN_DISCLAIMER}') && !plannerHeaderTsx.includes('not an official University'))) {
  fail('App missing unofficial-planner disclaimer');
} else {
  pass('App shows unofficial planner disclaimer');
}

const studentConfigSrc = fs.readFileSync('src/studentConfig.ts', 'utf8');
const ruleEngineSrc = fs.readFileSync('src/degrees/ruleEngine.ts', 'utf8');
if (studentConfigSrc.includes('Math.min(80') || appTsx.includes('max={80}')) {
  fail('Auflagen still allows 80 CP; Domain SoT ceiling is exact ≤30 (above excluded)');
}
if (!/ADMISSION_TARGET_MAX\s*=\s*30/.test(studentConfigSrc)) {
  fail('studentConfig.ts must export ADMISSION_TARGET_MAX = 30');
} else {
  pass('Auflagen ceiling is ADMISSION_TARGET_MAX = 30');
}
if (!mountsPlannerHeader || (!plannerHeaderTsx.includes('max={ADMISSION_TARGET_MAX}') && !plannerHeaderTsx.includes('max={30}'))) {
  fail('Auflagen header input must cap at Domain ceiling 30');
} else {
  pass('Auflagen header input caps at Domain ceiling 30');
}
if (!ruleEngineSrc.includes('clampAdmission')) {
  fail('withAdmissionTarget must clamp via clampAdmission so >30 is not a valid grand-total target');
} else {
  pass('Progress/grand-total path clamps Auflagen via clampAdmission');
}

console.log('\nCHECK 5: Data quality');
const placeholderSched = courses.filter(c =>
  (c.schedule||[]).some(s => (s.time||'').includes('not visible') || (s.room||'').includes('not visible'))
);
if (placeholderSched.length) warn(`${placeholderSched.length} courses still have placeholder schedules`);
else pass('No placeholder schedule strings');

const typoCourses = courses.filter(c => c.title.includes('Typology'));
if (typoCourses.length) fail(`Title typo "Typology" still present`);
else pass('No Typology/Topology title typo');

console.log('\nCHECK 6: Preset timetable + semester load (schedulability)');

const validateSrc = fs.readFileSync(__filename, 'utf8');
if (!validateSrc.includes("require('./src/conflicts.ts')")) {
  fail('CHECK 6 must require findConflicts from src/conflicts.ts (same implementation the timetable UI runs)');
} else {
  pass('CHECK 6 requires findConflicts from src/conflicts.ts');
}
if (/\bfunction parseTime\s*\(/.test(validateSrc)) {
  fail('weaker local parseTime copy must stay deleted; clash checks use src/conflicts.ts');
}

/** Cached historical overlaps in future, unaudited semesters; keep visible as warnings until live VV publication. */
const ALLOWED_PRESET_CLASHES = new Set([
  'AD-10906|ML-17165',
  'AD-10906|ML-13548',
  'ML-13548|ML-17165',
]);

// Plan step 52: uses src/conflicts.ts findConflicts (the same implementation
// the timetable UI runs) instead of a local re-implementation. Results are
// reduced to one entry per course pair, matching the previous report shape.
function semesterConflicts(ids, sem) {
  const idSet = new Set(ids);
  const semesterCourses = courses.filter((c) => idSet.has(c.id));
  const seen = new Set();
  const found = [];
  for (const pair of findConflicts(semesterCourses, sem)) {
    const key = [pair.courseA.id, pair.courseB.id].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({
      key,
      label: `${pair.day} ${pair.timeA} vs ${pair.timeB}: ${pair.courseA.id} vs ${pair.courseB.id} (${pair.courseA.title} / ${pair.courseB.title})`,
    });
  }
  return found;
}

function weekdaysUsed(ids) {
  const days = new Set();
  ids.forEach((id) => {
    const c = courses.find((x) => x.id === id);
    (c?.schedule || []).forEach((s) => {
      if (s.day) days.add(s.day);
    });
  });
  return days.size;
}

// Example outline keeps each semester within the honest load caps —
// SEM_LOAD_MAX from src/offering.ts (plan step 52), not a local copy.
let schedFails = 0;
for (const [sem, ids] of Object.entries(PRESET)) {
  const cp = ids.reduce((s, id) => s + (courses.find((c) => c.id === id)?.cp || 0), 0);
  const limit = SEM_LOAD_MAX[sem];
  if (cp > limit) {
    fail(`${sem.toUpperCase()} load ${cp} CP exceeds soft-schedulable max ${limit}`);
    schedFails++;
  } else {
    pass(`${sem.toUpperCase()} load ${cp} CP (max ${limit})`);
  }

  const conflicts = semesterConflicts(ids, sem);
  const blocked = conflicts.filter((c) => !ALLOWED_PRESET_CLASHES.has(c.key));
  const allowed = conflicts.filter((c) => ALLOWED_PRESET_CLASHES.has(c.key));
  if (blocked.length) {
    fail(`${sem.toUpperCase()} has ${blocked.length} non-allowlisted timetable clash(es):`);
    blocked.forEach((c) => console.log(`    ${c.label}`));
    schedFails++;
  } else if (allowed.length) {
    warn(
      `${sem.toUpperCase()} has ${allowed.length} provisional clash(es) in cached historical slots; recheck the live future-semester VV:`,
    );
    allowed.forEach((c) => console.log(`    ${c.label}`));
  } else {
    pass(`${sem.toUpperCase()} has no timetable clashes`);
  }

  const days = weekdaysUsed(ids);
  if (days >= 5 && sem !== 's4') {
    warn(`${sem.toUpperCase()} uses all ${days} weekdays — expect a heavy physical week`);
  }
}

// Hard invariant: Sci Comp practical must never share a semester with FDS
const semOf = (id) => Object.entries(PRESET).find(([, ids]) => ids.includes(id))?.[0];
if (semOf('AD-62060') && semOf('AD-62060') === semOf('S-45402')) {
  fail('AD-62060 (Sci Comp practical) and S-45402 (FDS) share a semester — Fri 10–12 double-book');
  schedFails++;
} else {
  pass('Sci Comp practical and Foundations of Distributed Systems are in different semesters');
}

if (schedFails === 0) pass('Preset schedulability gates cleared');


console.log('\nCHECK 7: Legacy VV detail cache');
if (fs.existsSync('vv_scrape_cache.json')) {
  const scraped = JSON.parse(fs.readFileSync('vv_scrape_cache.json', 'utf8'));
  const entries = Object.values(scraped);
  const ok = entries.filter((r) => r.status === 'ok').length;
  const withSched = entries.filter((r) => r.status === 'ok' && r.schedule?.length > 0).length;
  if (ok < 60) warn(`Only ${ok}/${entries.length} courses scraped from live VV`);
  else pass(`${ok}/${entries.length} courses scraped from live VV (${withSched} with schedules)`);
} else {
  warn('vv_scrape_cache.json not found');
}

console.log('\nCHECK 8: agent.md accuracy');
if (agentMd.includes('this student') || agentMd.includes('Visa:') || /Efringerstrasse/i.test(agentMd)) {
  fail('agent.md still contains personal student details');
} else {
  pass('agent.md has no personal student details');
}
if (!agentMd.includes('Last verified') && !agentMd.includes('last verified')) {
  warn('agent.md missing last-verified date');
}
if (agentMd.includes('exactly 120') || agentMd.includes('Exactly 120') || agentMd.includes('120 CP')) {
  pass('agent.md references 120 CP MSc');
} else {
  warn('agent.md may not state exact 120 MSc');
}
if (fs.existsSync('config/student.local.json') && !fs.readFileSync('.gitignore', 'utf8').includes('student.local.json')) {
  fail('config/student.local.json must be gitignored');
} else {
  pass('Private student config is gitignored');
}

function setDiff(a, b) {
  const bs = new Set(b);
  return [...a].filter((x) => !bs.has(x));
}

console.log('\nCHECK 9: VV coverage audit');
if (fs.existsSync('coverage_policy.json')) {
  const policy = coveragePolicy;
  const coveragePolicySrc = fs.readFileSync('src/coveragePolicy.ts', 'utf8');
  if (!coveragePolicySrc.includes('coverage_policy.json')) {
    fail('coveragePolicy must import coverage_policy.json for stale watches');
  } else {
    pass(`${(policy.staleWatchIds || []).length} stale-watch IDs aligned (coveragePolicy)`);
  }
  if (policy.moduleDiscrepancies?.length) {
    policy.moduleDiscrepancies.forEach((d) => {
      warn(`Module discrepancy ${d.id}: catalog=${d.catalogModule}, VV=${d.vvModulesTab} (${d.resolution})`);
    });
  }
  if (policy.lastVerified?.date) {
    pass(`VV audit stamped ${policy.lastVerified.date} (${policy.lastVerified.catalogCoursesWithVvDetail || '?'} detail pages)`);
  }
} else {
  warn('coverage_policy.json not found');
}

if (fs.existsSync('vv_module_manifest.json')) {
  const manifest = JSON.parse(fs.readFileSync('vv_module_manifest.json', 'utf8'));
  const manifestLabel = manifest.periodLabel || manifest.period || 'current term';
  const entries = Object.entries(manifest.modules || {}).flatMap(([moduleName, moduleEntries]) =>
    moduleEntries.filter((entry) => entry.code).map((entry) => ({ ...entry, moduleName })),
  );
  const uniqueCodes = [...new Set(entries.map((entry) => entry.code))];
  const catalogByCode = new Map(courses.map((course) => [course.code, course]));
  const missingCodes = uniqueCodes.filter((code) => !catalogByCode.has(code));
  if (missingCodes.length) fail(`${manifestLabel} module manifest courses missing from catalog: ${missingCodes.join(', ')}`);
  else pass(`${manifestLabel} manifest covers ${uniqueCodes.length} unique courses (${entries.length} module entries)`);

  const wrongModules = uniqueCodes.filter((code) => {
    const local = catalogByCode.get(code);
    const liveModules = entries.filter((entry) => entry.code === code).map((entry) => entry.moduleName);
    return local && !liveModules.includes(local.module);
  });
  if (wrongModules.length) fail(`Catalog module not present in live ${manifestLabel} cross-listings: ${wrongModules.join(', ')}`);
  else pass(`All ${manifestLabel} catalog module assignments occur in the live module tree`);

  const fieldMismatches = uniqueCodes.filter((code) => {
    const local = catalogByCode.get(code);
    const live = entries.find((entry) => entry.code === code && entry.moduleName === local?.module)
      || entries.find((entry) => entry.code === code);
    return local && live && (local.title !== live.title || local.cp !== live.cp);
  });
  if (fieldMismatches.length) fail(`${manifestLabel} title/CP mismatch: ${fieldMismatches.join(', ')}`);
  else pass(`${manifestLabel} titles and CP match the live module manifest`);

  const manifestDate = String(manifest.fetchedAt || '').slice(0, 10);
  const knownPeriods = [coveragePolicy.academicPeriod?.fall, coveragePolicy.academicPeriod?.spring];
  if (!knownPeriods.includes(manifest.period)) {
    fail(`Manifest period ${manifest.period} does not match a coverage policy academic period (${knownPeriods.join(', ')})`);
  }
  if (manifestDate !== coveragePolicy.lastVerified?.date) {
    warn(`Manifest date ${manifestDate || '?'} differs from policy stamp ${coveragePolicy.lastVerified?.date || '?'}`);
  } else {
    pass(`Live module manifest stamped ${manifestDate}`);
  }
} else if (fs.existsSync('vv_msc_ds_official.json')) {
  const audit = JSON.parse(fs.readFileSync('vv_msc_ds_official.json', 'utf8'));
  const realIds = courses.filter((c) => !['T-PREP', 'T-THESIS', 'E-PROJ6', 'E-PROJ12', 'ML-PROJ6', 'ML-PROJ12', 'S-PROJ6', 'S-PROJ12'].includes(c.id));
  const auditIds = new Set(audit.courses.map((c) => c.localId));
  const missing = realIds.filter((c) => !auditIds.has(c.id)).map((c) => c.id);
  const extra = [...auditIds].filter((id) => !realIds.some((c) => c.id === id));
  if (missing.length) fail(`VV audit missing catalog IDs: ${missing.join(', ')}`);
  else pass(`VV audit covers all ${realIds.length} non-synthetic catalog IDs`);
  if (extra.length) warn(`VV audit has extra IDs vs catalog: ${extra.join(', ')}`);
  const not2026 = audit.courses.filter(
    (c) => c.semester && !/2026/.test(String(c.semester))
  );
  const auditStaleIds = not2026.map((c) => c.localId).sort();
  const policyStaleSorted = [...(JSON.parse(fs.readFileSync('coverage_policy.json', 'utf8')).staleWatchIds || [])].sort();
  const auditPolicyDiff = [
    ...setDiff(auditStaleIds, policyStaleSorted),
    ...setDiff(policyStaleSorted, auditStaleIds),
  ];
  if (auditPolicyDiff.length) {
    warn(`VV audit non-2026 IDs differ from coverage_policy staleWatchIds: ${auditPolicyDiff.join(', ')}`);
  } else if (auditStaleIds.length === 11) {
    pass('11 stale VV semester entries match coverage_policy staleWatchIds (set equality)');
  } else {
    warn(`VV audit shows ${auditStaleIds.length} non-2026 semester entries (expected 11)`);
  }
  const rl = audit.courses.find((c) => c.code === '78174');
  if (rl && /2026/.test(String(rl.semester))) {
    pass('ML-78174 confirmed on VV for 2026');
  } else {
    warn('ML-78174 not confirmed FS/HS 2026 in vv_msc_ds_official.json');
  }
} else {
  warn('No VV audit artifact found — run npm run audit:modules');
}

console.log('\nCHECK 11: Field quality (template/generic detection)');
const SYNTHETIC_IDS = new Set(['T-PREP', 'T-THESIS', 'E-PROJ6', 'E-PROJ12', 'ML-PROJ6', 'ML-PROJ12', 'S-PROJ6', 'S-PROJ12']);
const text = (c, ...fields) => fields.map((f) => c[f]).filter(Boolean).join(' ');

const examXX = courses.filter((c) => /XX\.XX/.test(c.exam || ''));
if (examXX.length) warn(`Placeholder exam "XX.XX": ${examXX.length} course(s) — ${examXX.map((c) => c.id).join(', ')}`);
else pass('No placeholder "XX.XX" exams');

const genPrereq = courses.filter((c) => /general bachelor/i.test(c.prerequisites || ''));
if (genPrereq.length) warn(`Generic prerequisites ("general bachelor..."): ${genPrereq.map((c) => c.id).join(', ')}`);
else pass('No generic "general bachelor" prerequisites');

const seeVorlesung = courses.filter((c) => /s\.\s*vorlesung|siehe vorlesung/i.test(text(c, 'description', 'prerequisites')));
if (seeVorlesung.length) warn(`Descriptions deferring to lecture ("s. Vorlesung"): ${seeVorlesung.map((c) => c.id).join(', ')}`);
else pass('No "s. Vorlesung" description stubs');

const seeLecture = courses.filter((c) => /see lecture|see course/i.test(text(c, 'description', 'exam')));
if (seeLecture.length) warn(`Descriptions deferring to course ("See Lecture"): ${seeLecture.map((c) => c.id).join(', ')}`);
else pass('No "See Lecture" description stubs');

const tplSyllabus = courses.filter((c) =>
  Array.isArray(c.syllabus) &&
  c.syllabus.length === 3 &&
  /^understand\b/i.test(c.syllabus[0]) &&
  /^apply\b/i.test(c.syllabus[1]) &&
  /^analyze\b/i.test(c.syllabus[2])
);
if (tplSyllabus.length) warn(`${tplSyllabus.length} course(s) use the generic 3-item syllabus template (Understand/Apply/Analyze)`);
else pass('No generic 3-item syllabus templates');

const emptyDesc = courses.filter((c) => !SYNTHETIC_IDS.has(c.id) && !(c.description || '').trim());
if (emptyDesc.length) warn(`Empty descriptions on non-synthetic course(s): ${emptyDesc.map((c) => c.id).join(', ')}`);
else pass('All non-synthetic courses have descriptions');

const emptySyllabus = courses.filter((c) => !SYNTHETIC_IDS.has(c.id) && !(Array.isArray(c.syllabus) && c.syllabus.length));
if (emptySyllabus.length) warn(`Empty syllabi on non-synthetic course(s): ${emptySyllabus.map((c) => c.id).join(', ')}`);
else pass('All non-synthetic courses have syllabus entries');

console.log('\n=== SUMMARY ===');
console.log(`Errors: ${issues.length}`);
console.log(`Warnings: ${warnings.length}`);
if (issues.length) {
  issues.forEach(i => console.log(`  ERROR: ${i}`));
  process.exit(1);
}
console.log('\nAll critical checks passed.');
process.exit(0);
