import { useMemo, useRef, useState } from 'react';
import { downloadIcs, type BuildIcsOptions } from './ics';
import { calendarSelection } from './calendarSelection';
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
  const [selection] = useState(() => ({ ...calendarSelection(plan, PLAN_DISCLAIMER, options), programmeId }));
  const [selected, setSelected] = useState(() => new Set(selection.all));
  const reviewed = useMemo(() => selection.review(selected), [selection, selected]);
  const preview = reviewed.preview;
  useFocusTrap(dialog, { onEscape: onClose, initialFocusRef: close });
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="calendar-preview-title"
        aria-describedby="calendar-preview-summary" className="glass-panel share-card calendar-preview"
        style={{ overflowWrap: 'anywhere' }} onClick={event => event.stopPropagation()}>
        <h2 id="calendar-preview-title">Calendar export preview</h2>
        <p id="calendar-preview-summary" aria-live="polite">
          {preview.count ? `${preview.count} ${preview.count === 1 ? 'event' : 'events'} · ${preview.first} to ${preview.last}` : 'No events to download'}
        </p>
        <div className="calendar-preview__details" role="region" aria-label="Calendar export details" tabIndex={0}>
          {selection.choices.length > 1 && <fieldset style={{ minWidth: 0, marginBottom: 12 }}>
            <legend>Include courses ({selected.size} of {selection.choices.length})</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <button type="button" className="btn btn--ghost" aria-disabled={selected.size === selection.choices.length}
                onClick={() => { if (selected.size !== selection.choices.length) setSelected(new Set(selection.all)); }}>Select all courses</button>
              <button type="button" className="btn btn--ghost" aria-disabled={!selected.size}
                onClick={() => { if (selected.size) setSelected(new Set()); }}>Select no courses</button>
            </div>
            {selection.choices.map(course => (
              <label key={course.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '4px 0' }}>
                <input type="checkbox" checked={selected.has(course.id)}
                  aria-label={`Include ${course.label} (Semester ${course.id.slice(1, 2)})`}
                  onChange={() => setSelected(previous => {
                    const next = new Set(previous);
                    if (next.has(course.id)) next.delete(course.id); else next.add(course.id);
                    return next;
                  })} />
                <span>{course.label} · Semester {course.id.slice(1, 2)} · {course.dates.length} events
                  {course.estimated ? ' (weekly-pattern estimate)' : ''}</span>
              </label>
            ))}
            <p className="micro">Only selected courses appear in the downloaded calendar. Your plan stays unchanged.</p>
          </fieldset>}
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
          {!!selection.initial.omitted.length && <>
            <h3>Not included{selected.size !== selection.choices.length ? ' (original scope)' : ''}</h3>
            <ul>{selection.initial.omitted.map((slot, index) => <li key={index}>{slot.label}: {slot.reason}</li>)}</ul>
          </>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
          <button ref={close} type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
          <button type="button" className="btn" disabled={!preview.count} onClick={() =>
            { downloadIcs(preview.ics, selection.programmeId, reviewed.options); onClose(); }}>Download .ics</button>
        </div>
      </div>
    </div>
  );
}
