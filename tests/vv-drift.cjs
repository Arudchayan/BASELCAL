const { test } = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('../scripts/vv-drift.cjs');

const room = (name, time = '15:15 - 17:00') => ({ day: 'Wednesday', time, room: name });
const listing = (schedule, code = '45402', section = '01') => ({
  heading: code + '-' + section + ' - Seminar: Example (4 CP)', frequency: 'Every fall sem.', schedule,
});
const course = {
  id: 'S-45402', code: '45402',
  url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301991',
  schedule: [{ ...room('A'), from: '2027-02-24', until: '2027-06-02' }],
};
const modules = [[{ code: '45402', section: '02', vvId: '305500' }]];
const both = { 301991: listing([room('A')]), 305500: listing([room('A')], '45402', '02') };
const snapshots = { ...both, 305500: { schedule: both[305500].schedule } };
const audit = (details, courses = [course]) => check(courses, new Set(), snapshots, modules, async id => {
  const result = details[id];
  if (result instanceof Error) throw result;
  return result;
});

test('same schedule, including a date-bounded catalogue slot, does not report drift or edit data', async () => {
  const original = JSON.stringify(course);
  assert.deepEqual(await audit(both), { status: 'clean', checked: 2, unavailable: [], changes: [] });
  assert.equal(JSON.stringify(course), original);
});

test('moved section is detected even when a sibling still has the old room', async () => {
  const result = await audit({ ...both, 301991: listing([room('B')]) });
  assert.equal(result.status, 'drift');
  assert.deepEqual(result.changes, ['VV 301991: added Wednesday 15:15 - 17:00 @ B', 'VV 301991: removed Wednesday 15:15 - 17:00 @ A']);
  assert.deepEqual(await audit({ ...both, 301991: listing([room('B')]) }), result);
});

test('removed meeting and local catalogue room mismatch are real drift', async () => {
  assert.equal((await audit({ ...both, 301991: listing([]) })).status, 'drift');
  assert.deepEqual((await audit(both, [{ ...course, schedule: [room('C')] }])).changes,
    ['S-45402: catalogue slot not listed: Wednesday 15:15 - 17:00 @ C']);
});

test('timeout, error page, wrong course and invalid rows are inconclusive even if a sibling changed', async () => {
  for (const invalid of [new Error('timeout'), {}, listing([], '12345'), { ...listing([]), hasRoomSection: false }, listing([room('A', 'invalid')])]) {
    assert.deepEqual(await audit({ 301991: invalid, 305500: listing([room('B')], '45402', '02') }),
      { status: 'inconclusive', checked: 1, unavailable: ['301991'], changes: [] });
  }
});


test('same course with the wrong section is inconclusive at the expected URL', async () => {
  for (const rows of [[room('A')], [room('B')]]) {
    for (const id of ['301991', '305500']) {
      assert.deepEqual(await audit({ ...both, [id]: listing(rows, '45402', '99') }),
        { status: 'inconclusive', checked: 1, unavailable: [id], changes: [] });
    }
  }
});

test('the recurring audit ignores individual catalogue dates, not bounded weekly blocks', async () => {
  // VV 306209: the recurring header is a different room from the dated
  // February intensive and the actual Tuesday labs.
  const recurring = { day: 'Tuesday', time: '16:15 - 19:45', room: 'Seminarraum S15 HG.31' };
  const intensive = {
    day: 'Monday', time: '08:45 - 13:00', room: 'Pro Iure Auditorium EG.44',
    from: '2027-02-01', until: '2027-02-01',
  };
  const lab = { ...recurring, room: 'Grosses PC-Labor S18 HG.37', from: '2027-03-09', until: '2027-03-09' };
  const causal = {
    id: 'E-58920', code: '58920',
    url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306209',
    schedule: [intensive, lab],
  };
  const read = async () => listing([recurring], '58920');
  const run = schedule => check([{ ...causal, schedule }], new Set(), {}, [], read);

  assert.deepEqual(await run(causal.schedule), { status: 'clean', checked: 1, unavailable: [], changes: [] });
  const bounded = { ...recurring, from: '2027-03-02', until: '2027-05-18' };
  assert.equal((await run([...causal.schedule, bounded])).status, 'clean');
  assert.deepEqual((await run([...causal.schedule, { ...bounded, room: 'Old room' }])).changes,
    ['E-58920: catalogue slot not listed: Tuesday 16:15 - 19:45 @ Old room']);
});
