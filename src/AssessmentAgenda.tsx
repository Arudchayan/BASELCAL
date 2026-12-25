import { ASSESSMENT_CERTAINTY, formatAssessmentDate } from './assessments';
import { assessmentAgenda, type AgendaCourse, type AgendaSlot } from './assessmentAgendaModel';
import './assessment-agenda.css';

const slotLabel = (slot: AgendaSlot) => `${slot.courseTitle} — ${slot.label} (${slot.time ?? 'Time not published'})`;

export function AssessmentAgenda({ courses, term }: { courses: readonly AgendaCourse[]; term: string }) {
  const agenda = assessmentAgenda(courses, term);
  return (
    <section className="assessment-agenda" aria-label="Chronological assessment agenda">
      <h4>Assessment agenda</h4>
      <p>Same-day assessments are grouped by date, with published Basel times first. Confirmed overlaps are separate from possible overlaps; alternative windows are not booked appointments.</p>
      <p data-testid="assessment-overlap-summary"><strong>Confirmed overlap pairs: {agenda.confirmedCount}.</strong>{' '}
        Possible overlap pairs: {agenda.possibleCount}. Missing or uncertain times cannot establish an all-clear.</p>
      {!agenda.days.length && <p>No verified dated slots in the selected semester.</p>}
      <div className="assessment-agenda__days">
        {agenda.days.map(day => (
          <section key={day.date} className="assessment-agenda__day" data-testid="assessment-agenda-day">
            <h5><time dateTime={day.date}>{formatAssessmentDate(day.date)}</time></h5>
            <ul className="assessments-panel__slots">
              {day.slots.map(slot => <li key={slot.key} className="assessment-agenda__slot" data-certainty={slot.certainty}>
                <strong>{slot.time ?? 'Time not published'}</strong>{' · '}{ASSESSMENT_CERTAINTY[slot.certainty]}. {slot.courseTitle} — {slot.label}{slot.room && <> · {slot.room}</>}
                {slot.certainty === 'window' && <> (alternative window; no individual appointment confirmed)</>}
              </li>)}
            </ul>
            {day.confirmed.length > 0 && <ul className="assessment-agenda__pairs">
              {day.confirmed.map(({ first, second }) => <li data-testid="assessment-confirmed-overlap" key={JSON.stringify([first.key, second.key])}>
                <strong>Confirmed overlap:</strong> {slotLabel(first)} and {slotLabel(second)}.
              </li>)}
            </ul>}
            {day.unknown.length > 0 && <ul className="assessment-agenda__pairs">
              {day.unknown.map(({ first, second }) => <li data-testid="assessment-unknown-overlap" key={JSON.stringify([first.key, second.key])}>
                <strong>Same day; time overlap unknown:</strong> {first.courseTitle} — {first.label} and {second.courseTitle} — {second.label}.
              </li>)}
            </ul>}
            {day.possible.length > 0 && <ul className="assessment-agenda__pairs">
              {day.possible.map(({ first, second }) => <li data-testid="assessment-possible-overlap" key={JSON.stringify([first.key, second.key])}>
                <strong>Possible overlap:</strong> {slotLabel(first)} and {slotLabel(second)}. At least one time is not confirmed.
              </li>)}
            </ul>}
          </section>
        ))}
      </div>
      {agenda.unconfirmed.length > 0 && <>
        <h5>Unconfirmed or undated assessments</h5>
        <ul className="assessments-panel__slots" data-testid="assessment-agenda-undated">
          {agenda.unconfirmed.map(item => <li key={item.key} className="assessment-agenda__slot">
            <strong>{item.courseTitle} — {item.label}.</strong> {item.note}
          </li>)}
        </ul>
      </>}
      <p>Official listings and registration links remain in the per-course details below.</p>
    </section>
  );
}
