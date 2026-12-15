import { useStartTerm } from './startTermContext';
import { DEFAULT_START_TERM, semestersFor } from './semesterCalendar';
import { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, BookOpen, CheckCircle2, Info } from 'lucide-react';
import { MetricBox } from './MetricBox';
import { evaluatePack } from './degrees/ruleEngine';
import { getPackRules } from './degrees/registry';
import { useProgramme } from './programmeContext';
import { findConflicts, isHardClash } from './conflicts';
import { getPlacementWarnings } from './offering';
import { allPlannedCourses, type CompletedCourses } from './planStorage';
import { COVERAGE_POLICY, isStaleWatch, getModuleDiscrepancy } from './coveragePolicy';
import type { Course, PlanState, SemesterId } from './types';
import { creditModule, SEMESTER_IDS } from './types';
import { SEM_LOAD_MAX } from './types';
import { bucketColor } from './moduleColor';
import { useMotionPrefs } from './useMotionPrefs';
import { ContactHours } from './WeeklyContactSummary';
import { weeklyContactHours } from './contactHours';
import { mondayOfWeek, parseIsoDate, toIsoDate } from './scheduleDates';

type ConflictPair = {
  sem: SemesterId;
  day: string;
  timeA: string;
  timeB: string;
  courseA: Course;
  courseB: Course;
  hard: boolean;
};

function ConflictRow({ pair }: { pair: ConflictPair }) {
  const [expanded, setExpanded] = useState(false);
  const reactId = useId();
  const detailId = `${reactId}-detail`;
  const summary = `${pair.day} ${pair.timeA} vs ${pair.timeB} — ${pair.courseA.title} (${pair.courseA.code}) vs ${pair.courseB.title} (${pair.courseB.code})`;
  const detail = `Conflict: ${pair.courseA.title} (${pair.courseA.code}) vs ${pair.courseB.title} (${pair.courseB.code}). ${pair.day}: ${pair.timeA} overlaps ${pair.timeB} in ${pair.sem.toUpperCase()}.`;

  return (
    <li>
      <button
        type="button"
        className="conflict-row"
        aria-expanded={expanded}
        aria-controls={detailId}
        title={`Show conflict details for ${pair.courseA.title} (${pair.courseA.code}) and ${pair.courseB.title} (${pair.courseB.code})`}
        onClick={() => setExpanded((open) => !open)}
      >
        {summary}
      </button>
      {expanded && (
        <div id={detailId} className="conflict-suggest" role="region" aria-label="Conflict details">
          {detail}
        </div>
      )}
    </li>
  );
}

const BREAKDOWN_KEYS = ['admission', 'math', 'ml', 'systems', 'electives', 'thesis'] as const;

export function ProgressPanel({
  plan,
  courses: providedCourses,
  admissionTarget,
  completed,
  contactWeeks,
  onContactWeekChange,
}: {
  plan: PlanState;
  courses?: Course[];
  admissionTarget: number;
  completed: CompletedCourses;
  contactWeeks: Record<SemesterId, Date>;
  onContactWeekChange: (sem: SemesterId, date: Date) => void;
}) {
  const startTerm = useStartTerm();
  const { programmeId, manifest } = useProgramme();
  const packRules = getPackRules(programmeId);
  const motionPrefs = useMotionPrefs();
  const [showAllConflicts, setShowAllConflicts] = useState(false);
  const courses = providedCourses ?? allPlannedCourses(plan);
  const { stats, buckets, isComplete, issues, rules } = evaluatePack(
    courses,
    packRules,
    admissionTarget,
  );
  const earned = evaluatePack(courses.filter(({ id }) => completed[id] === true), packRules, admissionTarget).stats;
  const mscTarget = rules.mscTotal.target;
  const grandTarget = rules.grandTotal.target;

  const displayBuckets = buckets.filter((b) =>
    (b.key !== 'admission' || admissionTarget > 0) &&
    ['admission', 'math', 'ml', 'systems', 'foundationsSum', 'electives', 'thesis', 'mscTotal'].includes(b.key),
  );

  const placementIssues: string[] = [];
  for (const sem of SEMESTER_IDS) {
    for (const c of plan[sem]) {
      const warns = getPlacementWarnings(c, sem, startTerm).filter((w) => w.level === 'error');
      for (const w of warns) {
        placementIssues.push(`${c.title} (${sem}): ${w.message}`);
      }
    }
  }

  const allConflicts = SEMESTER_IDS.flatMap((sem) =>
    findConflicts(plan[sem], startTerm === DEFAULT_START_TERM ? undefined : sem, undefined, false, startTerm).map((pair) => {
      return {
        sem,
        ...pair,
        hard: isHardClash(pair.courseA, pair.courseB),
      };
    }),
  );
  const hardConflicts = allConflicts.filter((c) => c.hard);
  const softConflicts = allConflicts.filter((c) => !c.hard);
  const visibleHardConflicts = showAllConflicts ? hardConflicts : hardConflicts.slice(0, 12);
  const visibleSoftConflicts = showAllConflicts ? softConflicts : softConflicts.slice(0, 8);
  const hasHiddenConflicts = hardConflicts.length > 12 || softConflicts.length > 8;

  const bucketBreakdown = BREAKDOWN_KEYS.map((key) => ({
    key,
    bucket: buckets.find((b) => b.key === key),
    courses: courses.filter(
      (course) => creditModule(course) === rules[key]?.module,
    ),
  }));

  const loadIssues = SEMESTER_IDS.flatMap((sem) => {
    const cp = plan[sem].reduce((s, c) => s + c.cp, 0);
    const max = SEM_LOAD_MAX[sem];
    if (cp > max) return [`${sem.toUpperCase()}: ${cp} CP exceeds recommended max ${max}`];
    return [];
  });

  const staleInPlan = courses.filter((c) => isStaleWatch(c.id));
  const disputedInPlan = courses
    .map((c) => ({ course: c, discrepancy: getModuleDiscrepancy(c.id) }))
    .filter((x): x is { course: (typeof courses)[number]; discrepancy: NonNullable<ReturnType<typeof getModuleDiscrepancy>> } =>
      !!x.discrepancy,
    );
  const missingSchedule = courses.filter(
    (c) =>
      c.type !== 'Admission' &&
      c.module !== 'Thesis' &&
      !(c.when || '').toLowerCase().includes('learning contract') &&
      (!c.schedule || c.schedule.length === 0),
  );
  const hasProvisionalRl = courses.some((c) => c.id === 'ML-78174');
  const hasProvisionalRandomizedAlgorithms = courses.some((c) => c.id === 'M-77777');
  const taughtCourseCp = (semesterCourses: Course[]) => semesterCourses
    .filter((c) => c.type !== 'Admission' && c.module !== 'Thesis')
    .reduce((sum, c) => sum + c.cp, 0);
  const taughtBeforeS4 = (['s1', 's2', 's3'] as SemesterId[])
    .reduce((sum, sem) => sum + taughtCourseCp(plan[sem]), 0);
  const markedTaught = taughtCourseCp(courses.filter(({ id }) => completed[id] === true));
  const remainingTaughtInS4 = taughtCourseCp(plan.s4);
  const hasThesisInS4 = plan.s4.some((c) => c.id === 'T-THESIS');

  return (
    <motion.div
      initial={{ y: motionPrefs.y(20), opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={motionPrefs.reduceMotion ? motionPrefs.fade : { ...motionPrefs.slide, delay: 0.2 }}
      className="glass-panel"
      style={{ padding: '24px' }}
    >
      <h2 style={{ fontSize: '20px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <BookOpen size={20} color="var(--accent-primary)" />
        Curriculum Progress
      </h2>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.5 }}>
        Degree targets follow the {manifest.sources.rules}. Admission (Auflagen) is
        student-specific — currently {admissionTarget} CP, set from your letter (0 means none). Exact buckets fail
        on overshoot; foundations are minimums. Catalog review:{' '}
        {COVERAGE_POLICY.lastVerified.date}
        {!COVERAGE_POLICY.lastVerified.moduleManifestComplete && ' · VV module membership manifest incomplete'}.
      </p>

      <div style={{ marginBottom: 16, padding: '10px 12px', borderRadius: 8, background: 'var(--warn-bg)', color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--warn)' }}>Provisional from Spring 2027 onward.</strong>{' '}
        Future offerings and timetable slots have not been audited against their live VV semesters. Recheck before
        enrollment.
        {hasProvisionalRl && ' ML-78174 Reinforcement Learning is irregular and must be confirmed.'}
        {hasProvisionalRandomizedAlgorithms && ' M-77777 Randomized Algorithms is irregular and must be confirmed.'}
      </div>

      {hasThesisInS4 && (
        <div style={{ marginBottom: 16, padding: '10px 12px', borderRadius: 8, background: 'var(--accent-glow)', color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--accent-primary)' }}>Thesis gate:</strong>{' '}
          {taughtBeforeS4} taught-module CP are planned before Semester 4. You’ve marked {markedTaught} taught-module CP completed. Starting requires 76 earned taught-module CP and completed Master’s Thesis Prep. Check eligibility with the University.
          {remainingTaughtInS4 > 0
            ? ` Semester 4 contains the remaining ${remainingTaughtInS4} taught-module CP; complete them before the thesis presentation, reaching ${taughtBeforeS4 + remainingTaughtInS4} CP.`
            : ' All taught-module CP are placed before the thesis semester.'}
        </div>
      )}

      <div className="metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
        {displayBuckets.map((b) => (
          <MetricBox
            key={b.key}
            label={b.label}
            value={b.value}
            earned={Math.min(earned[b.key] ?? 0, b.kind === 'exact' ? b.target : b.value)}
            target={b.target}
            color={bucketColor(b.key)}
            kind={b.kind}
            status={b.status}
          />
        ))}
      </div>

      <details style={{ marginTop: 16 }}>
        <summary>Weekly contact hours</summary>
        <p className="micro">Scheduled lecture and practical time. Excludes self-study and sessions without times.
          Undated weekly slots are estimates; overlapping classes both count.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          {semestersFor(startTerm).map(({ id, title, provisional }) => (
            <section key={id} aria-label={`${title} contact hours`}>
              {provisional ? <p>{title}: teaching dates unpublished.</p> : <>
              <label>{title} · Week{' '}
                <input type="date" value={toIsoDate(contactWeeks[id])} onChange={event => {
                  const date = parseIsoDate(event.target.value);
                  if (date) onContactWeekChange(id, mondayOfWeek(date));
                }} />
              </label>
              <ContactHours week={contactWeeks[id]} load={weeklyContactHours(plan[id], contactWeeks[id], id, startTerm)} />
              </>}
            </section>
          ))}
        </div>
      </details>

      <details style={{ marginTop: '16px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
        <summary
          style={{
            cursor: 'pointer',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          Bucket breakdown
        </summary>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          {bucketBreakdown.map(({ key, bucket, courses: bucketCourses }) => (
            <details key={key} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '8px 10px' }}>
              <summary
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  color: 'var(--text-secondary)',
                  fontSize: '12px',
                }}
              >
                <span>{bucket?.label ?? key}</span>
                <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {bucketCourses.reduce((sum, course) => sum + course.cp, 0)} CP · {bucketCourses.length} course
                  {bucketCourses.length === 1 ? '' : 's'}
                </span>
              </summary>
              <div style={{ marginTop: '8px', color: 'var(--text-secondary)', fontSize: '12px', lineHeight: 1.5 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Contributes:</strong>{' '}
                {bucketCourses.length > 0
                  ? bucketCourses.map((course) => `${course.title} (${course.code})`).join(', ')
                  : 'None planned'}
              </div>
              {bucketCourses.length > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: '16px', color: 'var(--text-muted)', fontSize: '11px', lineHeight: 1.5 }}>
                  {bucketCourses.map((course) => (
                    <li key={course.id}>
                      {course.title} ({course.code}) · {course.cp} CP
                      {course.eligibleModules?.length ? ` · allocated to ${creditModule(course)}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ))}
        </div>
      </details>

      <div style={{ marginTop: '20px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        {admissionTarget === 0 && stats.admission === 0 ? null : stats.admission === admissionTarget ? (
          <div className="audit-chip audit-chip--ok">
            <CheckCircle2 size={18} /> Admission requirements exactly {stats.admission} CP.
          </div>
        ) : stats.admission > admissionTarget ? (
          <div className="audit-chip audit-chip--bad">
            <AlertCircle size={18} /> Admission overshoot: {stats.admission} / {admissionTarget} CP.
          </div>
        ) : (
          <div className="audit-chip audit-chip--warn">
            <AlertCircle size={18} /> Missing {admissionTarget - stats.admission} ECTS of admission requirements.
          </div>
        )}
        <div
          className={
            stats.mscTotal === mscTarget
              ? 'audit-chip audit-chip--ok'
              : stats.mscTotal > mscTarget
                ? 'audit-chip audit-chip--bad'
                : 'audit-chip'
          }
        >
          <Info size={18} /> MSc ECTS:{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {stats.mscTotal} / {mscTarget}
          </strong>
          {stats.grandTotal !== grandTarget && (
            <span style={{ marginLeft: 8 }}>
              (grand {stats.grandTotal}/{grandTarget})
            </span>
          )}
        </div>
        {isComplete && (
          <div className="audit-chip audit-chip--ok">
            <CheckCircle2 size={18} /> All degree buckets satisfied ({grandTarget} CP).
          </div>
        )}
        {isComplete && hardConflicts.length > 0 && (
          <div className="audit-chip audit-chip--warn">
            <AlertCircle size={18} /> CP-complete but has mandatory timetable overlaps — resolve before enrolling.
          </div>
        )}
      </div>

      {issues.length > 0 && (
        <div className="warn-block">
          <strong style={{ color: 'var(--text-primary)', textTransform: 'none', letterSpacing: 0 }}>
            Validation issues
          </strong>
          <ul>
            {issues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {loadIssues.length > 0 && (
        <div className="warn-block warn-block--warn">
          <strong>Semester load</strong>
          <ul>
            {loadIssues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {placementIssues.length > 0 && (
        <div className="warn-block warn-block--bad" role="alert">
          <strong>Semester offering mismatches</strong>
          <ul>
            {placementIssues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {hardConflicts.length > 0 && (
        <div className="warn-block warn-block--bad" role="alert">
          <strong>Mandatory timetable conflicts</strong>
          <ul>
            {visibleHardConflicts.map((pair) => (
              <ConflictRow
                key={`${pair.sem}-${pair.day}-${pair.courseA.id}-${pair.courseB.id}`}
                pair={pair}
              />
            ))}
          </ul>
        </div>
      )}

      {softConflicts.length > 0 && (
        <div className="warn-block warn-block--warn">
          <strong>Other timetable overlaps</strong>
          <ul>
            {visibleSoftConflicts.map((pair) => (
              <ConflictRow
                key={`${pair.sem}-${pair.day}-${pair.courseA.id}-${pair.courseB.id}`}
                pair={pair}
              />
            ))}
          </ul>
        </div>
      )}

      {hasHiddenConflicts && (
        <button
          type="button"
          className="btn btn--ghost"
          aria-expanded={showAllConflicts}
          aria-label={showAllConflicts ? 'Show fewer timetable conflicts' : 'Show all timetable conflicts'}
          onClick={() => setShowAllConflicts((visible) => !visible)}
          style={{ alignSelf: 'flex-start', marginTop: 8 }}
        >
          {showAllConflicts ? 'Show fewer conflicts' : 'Show all conflicts'}
        </button>
      )}

      {disputedInPlan.length > 0 && (
        <div className="warn-block warn-block--warn">
          <strong>Disputed module membership (pending program PDF)</strong>
          <p>
            Catalog module tags follow the program PDF when known; VV Modules tab may list a different bucket.
            Confirm with Studiensekretariat before counting toward a foundation vs elective.
          </p>
          <ul>
            {disputedInPlan.map(({ course, discrepancy }) => (
              <li key={course.id}>
                <span title={discrepancy.note}>
                  {course.title} ({course.code})
                </span>
                : catalog “{discrepancy.catalogModule}” vs VV “{discrepancy.vvModulesTab}”
              </li>
            ))}
          </ul>
        </div>
      )}

      {missingSchedule.length > 0 && (
        <div className="warn-block warn-block--warn">
          <strong>Schedule unknown — conflict check incomplete</strong>
          <p>
            These planned courses have no VV timetable slots, so absence of conflicts does not mean they are
            conflict-free.
          </p>
          <ul>
            {missingSchedule.map((c) => (
              <li key={c.id}>
                {c.title} ({c.code})
              </li>
            ))}
          </ul>
        </div>
      )}

      {staleInPlan.length > 0 && (
        <div className="warn-block warn-block--warn">
          <strong>Verify VV offering before enrolling</strong>
          <p>
            {staleInPlan.length} course(s) in your plan have VV semester metadata older than{' '}
            {COVERAGE_POLICY.lastVerified?.date ? 'HS/FS 2026' : 'the current audit window'} (irregular or biennial).
            CP counts still apply; confirm the course runs in your target semester.
          </p>
          <ul>
            {staleInPlan.map((c) => (
              <li key={c.id}>
                {c.title} ({c.code})
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}
