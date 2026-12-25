import { useStartTerm } from './startTermContext';
import { PrerequisiteHints } from './PrerequisiteHints';
import type { PrerequisiteHint } from './prerequisites';
import { useLayoutEffect, type ReactNode } from 'react';
import { AlertCircle, BookOpen, Calendar, Maximize2, Zap } from 'lucide-react';
import { isMandatoryAttendance, WEEKEND_DAYS } from './conflicts';
import { parseOffering } from './offering';
import type { Course, SemesterId } from './types';
import { academicPrerequisitesFor, registrationListingTerm, registrationNoteFor } from './registrationNotes';

type Props = {
  onReady: () => void;
  course: Course;
  plannedSemester?: SemesterId;
  timetableChanges?: ReactNode;
  completed?: boolean;
  onToggleCompleted?: () => void;
  prerequisiteHints?: PrerequisiteHint[];
  onDismissPrerequisites?: () => void;
};
export default function CourseDetailsBody({ onReady, course, plannedSemester, timetableChanges, completed, onToggleCompleted, prerequisiteHints, onDismissPrerequisites }: Props) {
  useLayoutEffect(onReady, [onReady]);
  const startTerm = useStartTerm();
  const prerequisites = academicPrerequisitesFor(course);
  const registration = registrationNoteFor(course, plannedSemester, startTerm);
  const officialHref = registration?.url ?? course.url;
  const listing = !registration && registrationListingTerm(course);
  const officialLabel = listing ? `Open ${listing} listing` : 'Open official course page';
  const offering = parseOffering(course.when);
  const missingField = 'Not specified — verify VV';
  const noFixedSchedule = course.scheduleStatus === 'contract' || course.scheduleStatus === 'thesis';
  const mandatoryAttendance = isMandatoryAttendance(course);
  const offeringLabel = course.when
    ? `Offering: ${course.when} — ${offering.season}${offering.biennial ? ', biennial' : ''}`
    : `Offering: ${missingField}`;

  return <>
    <div>
        <strong
          style={{
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '8px',
            fontSize: '10.5px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          <Zap size={13} color="var(--accent-primary)" /> Course description
        </strong>
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {course.description || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{missingField}</span>}
        </div>
    </div>

    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '16px',
        background: 'transparent',
        padding: '16px',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div>
          <strong
            style={{
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '4px',
              fontSize: '10.5px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Lecturer
          </strong>
          <div
            style={{
              fontSize: '14px',
              color: course.lecturer ? 'var(--text-secondary)' : 'var(--text-muted)',
              fontStyle: course.lecturer ? 'normal' : 'italic',
            }}
          >
            {course.lecturer || missingField}
          </div>
      </div>
      <div>
          <strong
            style={{
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '4px',
              fontSize: '10.5px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Exam Type
          </strong>
          <div
            style={{
              fontSize: '14px',
              color: course.exam ? 'var(--text-secondary)' : 'var(--text-muted)',
              fontStyle: course.exam ? 'normal' : 'italic',
            }}
          >
            {course.exam || missingField}
          </div>
      </div>
      <div>
          <strong
            style={{
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '4px',
              fontSize: '10.5px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Offering
          </strong>
          <div
            style={{
              fontSize: '14px',
              color: course.when ? 'var(--text-secondary)' : 'var(--text-muted)',
              fontStyle: course.when ? 'normal' : 'italic',
            }}
          >
            {course.when || missingField}
          </div>
      </div>
    </div>

    <div
      style={{
        background: 'transparent',
        padding: '12px 16px',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <strong
        style={{
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginBottom: '8px',
          fontSize: '10.5px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        <AlertCircle size={13} color="var(--text-muted)" /> Placement warnings
      </strong>
      <div
        style={{
          fontSize: '14px',
          color: course.when ? 'var(--text-secondary)' : 'var(--text-muted)',
          fontStyle: course.when ? 'normal' : 'italic',
        }}
      >
        {offeringLabel}
      </div>
      {noFixedSchedule && (
        <div style={{ marginTop: '8px', fontSize: '13px', color: 'var(--text-muted)' }}>
          No fixed schedule (remote-friendly)
        </div>
      )}
    </div>

    <div>
      <strong
        style={{
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginBottom: '8px',
          fontSize: '10.5px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        <Calendar size={13} color="var(--text-muted)" /> Attendance sensitivity
      </strong>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          fontSize: '11px',
          fontWeight: 600,
          padding: '4px 8px',
          borderRadius: '12px',
          background: mandatoryAttendance ? 'var(--accent-glow)' : 'var(--bg-tertiary)',
          color: mandatoryAttendance ? 'var(--text-primary)' : 'var(--text-secondary)',
          border: mandatoryAttendance ? '1px solid var(--accent-primary)' : '1px solid transparent',
        }}
      >
        {mandatoryAttendance ? 'Mandatory attendance (hard clash if overlapping)' : 'Flexible / exam-only'}
      </span>
    </div>

    <div>
        <strong
          style={{
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '8px',
            fontSize: '10.5px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          <Calendar size={13} color="var(--text-muted)" /> Weekly Schedule
        </strong>
        {course.schedule?.some((session) => WEEKEND_DAYS.includes(session.day)) && (
          <p className="micro" style={{ margin: '0 0 8px' }}>This course has a weekend session.</p>
        )}
        {course.schedule && course.schedule.length > 0 ? (
          <ul
            style={{
              margin: 0,
              paddingLeft: '0',
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {course.schedule.map((sess, i) => (
              <li
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: 'var(--bg-secondary)',
                  padding: '12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontWeight: 600, width: '90px' }}>{sess.day}</div>
                <div className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--accent-primary)' }}>{sess.time}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {sess.room}
                  {sess.from && sess.until && (
                    <div className="num">{sess.from === sess.until ? sess.from : `${sess.from} – ${sess.until}`}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
            {noFixedSchedule ? 'No fixed schedule (remote-friendly)' : missingField}
          </div>
        )}
    </div>

    {onToggleCompleted && (
    <button type="button" className="btn btn--ghost" aria-pressed={completed}
      aria-label={`Completed: ${course.title}`} onClick={onToggleCompleted}>
      {completed && <span aria-hidden="true">✓ </span>}Completed
    </button>
  )}
  {timetableChanges}

    <div>
        <strong
          style={{
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '8px',
            fontSize: '10.5px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          <BookOpen size={13} color="var(--text-muted)" /> Syllabus Highlights
        </strong>
        {course.syllabus && Array.isArray(course.syllabus) && course.syllabus.length > 0 ? (
          <ul
            style={{
              margin: 0,
              paddingLeft: '24px',
              lineHeight: 1.6,
              color: 'var(--text-secondary)',
              fontSize: '13.5px',
            }}
          >
            {course.syllabus.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ) : (
          <div style={{ fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>{missingField}</div>
        )}
    </div>

    <div
      style={{
        background: prerequisites ? 'var(--bad-bg)' : 'transparent',
        border: prerequisites ? '1px solid var(--bad)' : '1px solid var(--border-subtle)',
        padding: '16px',
        borderRadius: '10px',
      }}
    >
      <strong
        style={{
          color: prerequisites ? 'var(--bad)' : 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginBottom: '8px',
          fontSize: '10.5px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        <AlertCircle size={13} color={prerequisites ? 'var(--bad)' : 'var(--text-muted)'} /> Prerequisites
      </strong>
      <div
        style={{
          fontSize: '14px',
          color: prerequisites ? 'var(--text-secondary)' : 'var(--text-muted)',
          lineHeight: 1.6,
          fontStyle: prerequisites ? 'normal' : 'italic',
        }}
      >
        {prerequisites || missingField}
      </div>
      <PrerequisiteHints hints={prerequisiteHints} onDismiss={onDismissPrerequisites} />
    </div>

    {registration && (
      <section aria-label="Registration note" style={{ padding: '16px', border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
        <strong>Registration note</strong>
        <p style={{ marginBottom: 0 }}>
          {registration.section} · {registration.term}: {registration.cap} places, {registration.allocation}.
          {'firstMeeting' in registration && <> To confirm registration, attend the first meeting on <time dateTime={registration.firstMeeting}>{registration.firstMeetingLabel}</time>. The official listing explains what to do if you cannot attend for an urgent reason.</>}{' '}
          Planning this course does not register you or show whether places are available.
        </p>
      </section>
    )}

    {officialHref ? (
      <a
        href={officialHref}
        target="_blank"
        rel="noreferrer"
        style={{
          marginTop: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          color: 'var(--accent-primary)',
          textDecoration: 'none',
          fontWeight: 'bold',
        }}
      >
        {officialLabel} <Maximize2 size={16} />
      </a>
    ) : (
      <div style={{ marginTop: 'auto', fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
        Official course page: {missingField}
      </div>
    )}
  </>;
}
