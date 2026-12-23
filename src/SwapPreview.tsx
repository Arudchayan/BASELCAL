import { useStartTerm } from './startTermContext';
import { DEFAULT_START_TERM } from './semesterCalendar';
import { useId, useMemo, useRef, useState } from 'react';
import type { Course, PlanState, SemesterId } from './types';
import { courseFullLabel } from './courseLabel';
import { rankSwaps, type DatedClash, type SwapChoice } from './planSwap';
import { AI_PRACTICALS, SPRING_SECTION_SOURCES } from './sectionChoices';
import { useFocusTrap } from './useFocusTrap';

function ClashList({ title, rows }: { title: string; rows: DatedClash[] }) {
  return <details open={rows.length > 0 && title !== 'Remaining'} style={{ marginTop: 8 }}>
    <summary>{title} ({rows.length})</summary>
    {rows.length ? <ul>{rows.map(({ date, a, b, timeA, timeB }) =>
      <li key={JSON.stringify([date, a.id, b.id, timeA, timeB])}>{date}: {courseFullLabel(a)} ({timeA}) and {courseFullLabel(b)} ({timeB})</li>
    )}</ul> : <p>None in the currently published times.</p>}
  </details>;
}

export function SwapPreview({ plan, sem, participants, shortlist, onClose, onApply }: {
  plan: PlanState; sem: SemesterId; participants: Course[]; shortlist: Course[];
  onClose: () => void; onApply: (id: string, choice: SwapChoice) => void;
}) {
  const startTerm = useStartTerm();
  const [id, setId] = useState(participants[0].id);
  const [selection, setSelection] = useState('');
  const current = plan[sem].find(item => item.id === id);
  const dialog = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLSelectElement>(null);
  const titleId = useId();
  useFocusTrap(dialog, { onEscape: onClose, initialFocusRef: first });
  const available = useMemo(() => {
    const choices: { key: string; label: string; choice: SwapChoice }[] = shortlist.map(course => ({
      key: course.id, label: courseFullLabel(course), choice: { course },
    }));
    if (current?.id === 'ML-13548' && sem === 's2' && startTerm === DEFAULT_START_TERM) {
      for (const [index, practical] of AI_PRACTICALS.entries()) {
        choices.push({ key: practical, label: `${index === 0 ? 'Wednesday' : 'Friday'} AI practical (${practical})`, choice: { practical } });
      }
    }
    return rankSwaps(plan, sem, id, choices, startTerm);
  }, [current, id, plan, sem, shortlist, startTerm]);
  const chosen = available.find(item => item.key === selection);
  const preview = chosen?.preview;
  const practicalOptions = available.some(option => 'practical' in option.choice);
  return <div className="modal-backdrop" onClick={onClose}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}
      className="glass-panel share-card" onClick={event => event.stopPropagation()}
      style={{ maxHeight: '85vh', overflowY: 'auto' }}>
      <h2 id={titleId}>Try a swap</h2>
      <p>Preview this semester. The plan and exports change only if you apply. This does not check seats or enrol you.</p>
      <label>Replace or change section for{' '}
        <select ref={first} value={id} onChange={event => { setId(event.target.value); setSelection(''); }}>
          {participants.map(course => <option key={course.id} value={course.id}>{courseFullLabel(course)}</option>)}
        </select>
      </label>
      <label>Alternative{' '}
        <select value={selection} onChange={event => setSelection(event.target.value)}>
          <option value="">Select a shortlisted course or section</option>
          {available.map(option => <option key={option.key} value={option.key}>{option.label}{option.preview.unpublished.length ? ' (Times unpublished or unavailable)' : ''}</option>)}
        </select>
      </label>
      {!available.length && <p>No eligible alternative. Add an unplanned course to your wishlist to compare it.</p>}
      {practicalOptions && <p className="micro">Official Spring 2027 comparison: AI practicals use the published AI and ML sessions, including the ML practical. {current?.practicalChoice ? '' : 'Wednesday is the comparison baseline, not a claim that you selected it.'} Wishlist courses use the saved timetable.</p>}
      {!!available.length && <ol aria-label="Dated conflict comparisons">
        {available.map(({ key, label, preview: impact }) => <li key={key}>
          <details open={selection === key || undefined}>
            <summary>{label}: {impact.removed.length} removed, {impact.introduced.length} introduced, {impact.remaining.length} remaining{impact.unpublished.length ? ' · Times unpublished or unavailable' : ''}</summary>
            <ClashList title="Removed" rows={impact.removed} />
            <ClashList title="Introduced" rows={impact.introduced} />
            <ClashList title="Remaining" rows={impact.remaining} />
            {!!impact.unpublished.length && <p>Times unpublished or unavailable: {impact.unpublished.map(courseFullLabel).join('; ')}. These courses may have other clashes.</p>}
          </details>
        </li>)}
      </ol>}
      <div role="status">
        {preview && <p>
          <span>Credit change: {preview.creditDelta > 0 ? '+' : ''}{preview.creditDelta} CP.</span>{' '}
          {preview.removed.length} conflicts removed, {preview.introduced.length} introduced, {preview.remaining.length} remaining.
        </p>}
      </div>
      {preview && chosen && <>
        {'practical' in chosen.choice && <>
          <p>Apply changes only the selected AI practical.</p>
          <ul>{SPRING_SECTION_SOURCES.map(source => <li key={source.href}><a href={source.href} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul>
        </>}
        <p className="micro">Undated catalogue times are projected over the teaching period; confirm them in the course directory.</p>
      </>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" disabled={!preview} onClick={() => chosen && onApply(id, chosen.choice)}>Apply swap</button>
      </div>
    </div>
  </div>;
}
