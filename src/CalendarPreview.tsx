import { useRef, useState } from 'react';
import { downloadIcs, previewCalendar, type BuildIcsOptions } from './ics';
import { PLAN_DISCLAIMER } from './planStorage';
import type { PlanState, SemesterId } from './types';
import { useStartTerm } from './startTermContext';
import { useFocusTrap } from './useFocusTrap';

type Props = { plan: PlanState; programmeId: string; scope: string | true; semester: SemesterId; onClose: () => void };

export default function CalendarPreview({ plan, programmeId, scope, semester, onClose }: Props) {
  const startTerm = useStartTerm();
  const options: BuildIcsOptions = scope === true ? { startTerm } :
    { startTerm, sems: [semester], courseIds: scope ? [scope] : undefined };
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [preview] = useState(() => previewCalendar(plan, PLAN_DISCLAIMER, options));
  useFocusTrap(dialog, { onEscape: onClose, initialFocusRef: close });
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="calendar-preview-title"
        aria-describedby="calendar-preview-summary" className="glass-panel share-card calendar-preview"
        style={{ overflowWrap: 'anywhere' }} onClick={event => event.stopPropagation()}>
        <h2 id="calendar-preview-title">Calendar export preview</h2>
        <p id="calendar-preview-summary">
          {preview.count ? `${preview.count} ${preview.count === 1 ? 'event' : 'events'} · ${preview.first} to ${preview.last}` : 'No events to download'}
        </p>
        <div className="calendar-preview__details" role="region" aria-label="Calendar export details" tabIndex={0}>
          {preview.courses.map(course => (
            <details key={course.id}>
              <summary tabIndex={0}>{course.label}: {course.dates.length} {course.dates.length === 1 ? 'event' : 'events'}
                {course.estimated ? ' (weekly-pattern estimate)' : ''}</summary>
              <ul>{course.dates.map((date, index) => <li key={index}>{date}</li>)}</ul>
            </details>
          ))}
          {!!preview.breaks.length && <>
            <h3>Teaching breaks excluded</h3>
            <ul>{preview.breaks.map(day => <li key={day}>{day}</li>)}</ul>
          </>}
          {!!preview.omitted.length && <>
            <h3>Not included</h3>
            <ul>{preview.omitted.map((slot, index) => <li key={index}>{slot.label}: {slot.reason}</li>)}</ul>
          </>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
          <button ref={close} type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
          <button type="button" className="btn" disabled={!preview.count} onClick={() =>
            { downloadIcs(preview.ics, programmeId, options); onClose(); }}>Download .ics</button>
        </div>
      </div>
    </div>
  );
}
