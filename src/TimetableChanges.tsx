import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { COVERAGE_POLICY, isStaleWatch } from './coveragePolicy';
import { compareTimetable, officialTimetableLink, readTimetableSnapshot, timetableSnapshot, timetableStorageKey, type SavedTimetable } from './timetableChange';
import type { Course, ScheduleSession } from './types';
import { registrationListingTerm } from './registrationNotes';

function SlotList({ slots }: { slots: ScheduleSession[] }) {
  return slots.length ? (
    <ul>
      {slots.map(({ day, time, room, from, until }, i) => (
        <li key={i}>{day} {time} · {room}{from || until ? ` · ${from ?? '…'} to ${until ?? '…'}` : ''}</li>
      ))}
    </ul>
  ) : <p>No matching slot.</p>;
}

export type TimetableChangesProps = {
  programmeId: string;
  section: Pick<Course, 'id' | 'title' | 'url' | 'practicalChoice'>;
  current?: Course;
  currentOfferingUrl?: string;
  saved: SavedTimetable | null;
  onSaved: (snapshot: SavedTimetable) => void;
};

export function TimetableChanges({ programmeId, section, current, currentOfferingUrl, saved, onSaved }: TimetableChangesProps) {
  const baseline = saved?.section === section.id ? saved : null;
  const [status, setStatus] = useState<string | true | null>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const returnToSummary = useRef(false);

  useLayoutEffect(() => {
    if (!baseline || !returnToSummary.current) return;
    returnToSummary.current = false;
    if (document.activeElement === document.body) summaryRef.current?.focus();
  }, [baseline]);
  const offeringLink = officialTimetableLink(currentOfferingUrl);
  const sectionLink = offeringLink ?? officialTimetableLink(section.url);
  const alternate = Boolean(section.practicalChoice);
  const snapshot = alternate || isStaleWatch(section.id) || sectionLink !== officialTimetableLink(current?.url)
    ? null : timetableSnapshot(current);
  const comparison = compareTimetable(baseline, snapshot);
  // A saved historical listing is not a substitute for a verified current offering.
  // Snapshot comparison still fails closed when the catalogue does not match it.
  const link = alternate ? null : (offeringLink ?? baseline?.listing ?? sectionLink);
  const listing = !offeringLink && registrationListingTerm({ id: section.id, url: link ?? undefined });
  const linkLabel = listing ? `Open ${listing} timetable listing` : 'Open official timetable listing';
  const verified = snapshot ? current?.timetableVerifiedAt : undefined;
  const catalogueReviewed = COVERAGE_POLICY.lastVerified.date;

  function saveBaseline(event: MouseEvent<HTMLButtonElement>) {
    if (!snapshot || (baseline && comparison.kind !== 'changed')) return;
    const next = { ...snapshot, title: section.title, savedOn: new Date().toISOString().slice(0, 10) };
    try {
      const key = timetableStorageKey(programmeId);
      // Best-effort comparison against the displayed baseline, not a lock.
      if (baseline && JSON.stringify(readTimetableSnapshot(localStorage.getItem(key))) !== JSON.stringify(baseline)) {
        setStatus('Snapshot changed. Reload to review.');
        return;
      }
      localStorage.setItem(key, JSON.stringify(next));
      returnToSummary.current = document.activeElement === event.currentTarget;
      onSaved(next);
      setStatus(true);
    } catch {
      setStatus('Could not save the timetable snapshot on this device.');
    }
  }

  return (
    <details>
      <summary ref={summaryRef}>Timetable changes</summary>
      <div role="status">{status === true ? <p>Timetable snapshot saved.</p> : null}</div>
      {baseline && <p>Snapshot saved <time dateTime={baseline.savedOn}>{baseline.savedOn}</time>.</p>}
      <p>{verified ? <>Timetable last verified: <time dateTime={verified}>{verified}</time>.</> :
        <>Catalogue last reviewed: <time dateTime={catalogueReviewed}>{catalogueReviewed}</time>. Timetable check date unavailable.</>}
        {' '}Catalogue weekly slots only, not a live check.</p>
      {comparison.kind === 'unconfirmed' && (
        <p>{alternate
          ? 'Unconfirmed: the selected practical is not in the bundled catalogue. Saved snapshot unchanged.'
          : 'Unconfirmed: listing, time or room not confirmed. Not evidence of cancellation.'}</p>
      )}
      {comparison.kind === 'no-baseline' && (
        <>
          <p>No saved snapshot for this section. Save one to compare later. Plan and credits stay unchanged.</p>
          {saved && <p>This replaces the snapshot for {saved.title}.</p>}
        </>
      )}
      {typeof status === 'string' && <p role="alert">{status}</p>}
      {comparison.kind === 'same' && <p>No timetable differences from your saved snapshot.</p>}
      {comparison.kind === 'changed' && (
        <>
          <strong>Saved snapshot</strong>
          <SlotList slots={comparison.before} />
          <strong>Current catalogue</strong>
          <SlotList slots={comparison.after} />
        </>
      )}
      {(comparison.kind === 'changed' || comparison.kind === 'no-baseline') && (
        <button type="button" className="btn" onClick={saveBaseline}>
          {baseline ? 'Acknowledge timetable changes' : saved ? 'Replace saved timetable snapshot' : 'Save timetable snapshot'}
        </button>
      )}
      {link && <p><a href={link} target="_blank" rel="noreferrer">{linkLabel}</a></p>}
    </details>
  );
}
