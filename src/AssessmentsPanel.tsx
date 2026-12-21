import { useStartTerm } from './startTermContext';
import { useId, useState } from 'react';
import { ASSESSMENT_CERTAINTY, assessmentsFor, formatAssessmentDate } from './assessments';
import type { Course, SemesterId } from './types';

export function AssessmentsPanel({ courses, semester }: { courses: readonly Course[]; semester: SemesterId }) {
  const startTerm = useStartTerm();
  const [expanded, setExpanded] = useState(false);
  const labelId = useId();
  const contentId = useId();

  return (
    <section className="assessments-panel" aria-labelledby={labelId}>
      <h3 className="assessments-panel__heading">
        <button
          type="button"
          className="btn btn--ghost"
          id={labelId}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded((value) => !value)}
        >
          Assessments for my plan
        </button>
      </h3>
      <div id={contentId} hidden={!expanded}>
        {expanded && (
          <>
            <p>Selected semester only. Times are local to Basel. This list does not change your timetable or calendar.</p>
            {courses.length === 0 ? (
              <p>No courses in this semester yet.</p>
            ) : (
              <ul className="assessments-panel__courses">
                {courses.map((course) => {
                  const { sourceUrl, registrationUrl, entries } = assessmentsFor(course.id, semester, startTerm);
                  return (
                    <li key={course.id}>
                      <h4>{course.title}</h4>
                      {sourceUrl && (
                        <a
                          href={sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Official listing for ${course.title} (opens in a new tab)`}
                        >
                          Official listing
                        </a>
                      )}
                      {registrationUrl && (
                        <p><a href={registrationUrl} target="_blank" rel="noopener noreferrer">
                          Faculty exam registration guidance
                        </a></p>
                      )}
                      <ul className="assessments-panel__entries">
                        {entries.map((entry) => (
                          <li key={entry.label} className={`assessment-entry assessment-entry--${entry.certainty}`}>
                            <span className="assessment-entry__status">{ASSESSMENT_CERTAINTY[entry.certainty]}</span>
                            {' '}{entry.label}
                            {entry.certainty === 'unconfirmed' ? (
                              <p>{entry.note}</p>
                            ) : (
                              <>
                                <ul className="assessments-panel__slots">
                                  {entry.slots.map(({ date, time, room }) => (
                                    <li key={date}><time dateTime={date}>{formatAssessmentDate(date)}</time> · {time}{room && <> · {room}</>}</li>
                                  ))}
                                </ul>
                                {entry.certainty === 'window' && <p>No individual appointment confirmed.</p>}
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
