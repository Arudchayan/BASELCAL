import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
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
  ) : <p>No corresponding slot listed.</p>;
}

export type TimetableChangesProps = {
  programmeId: string;
  section: Pick<Course, 'id' | 'title' | 'url' | 'practicalChoice'>;
  current?: Course;
  currentOfferingUrl?: string;
  saved: SavedTimetable | null;
  onSaved: (snapshot: SavedTimetable) => void;
};

export default function TimetableChangesBody({ programmeId, section, current, currentOfferingUrl, saved, onSaved, summaryRef }: TimetableChangesProps & { summaryRef: RefObject<HTMLElement | null> }) {
  const baseline = saved?.section === section.id ? saved : null;
  const [storageError, setStorageError] = useState<'save' | 'stale' | null>(null);
  const [savedSection, setSavedSection] = useState<{ section: string; acknowledged: boolean } | null>(null);
  const returnToSummary = useRef(false);

  useLayoutEffect(() => {
    if (!baseline || !returnToSummary.current) return;
    returnToSummary.current = false;
    if (document.activeElement === document.body) summaryRef.current?.focus();
  }, [baseline, summaryRef]);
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
    if (!snapshot || (comparison.kind !== 'no-baseline' && comparison.kind !== 'changed')) return;
    const acknowledging = comparison.kind === 'changed';
    const next = { ...snapshot, title: section.title, savedOn: new Date().toISOString().slice(0, 10) };
    try {
      const key = timetableStorageKey(programmeId);
      if (acknowledging) {
        // Best-effort CAS of the normalized snapshot actually shown in this diff.
        // A replacement/deletion/malformed or different listing may not be overwritten.
        const stored = readTimetableSnapshot(localStorage.getItem(key));
        if (!stored || JSON.stringify(stored) !== JSON.stringify(baseline)) {
          setStorageError('stale');
          return;
        }
      }
      localStorage.setItem(key, JSON.stringify(next));
      returnToSummary.current = document.activeElement === event.currentTarget;
      setSavedSection({ section: section.id, acknowledged: acknowledging });
      onSaved(next);
      setStorageError(null);
    } catch {
      setStorageError('save');
    }
  }

  return (
    <>
      <div role="status">{savedSection?.section === section.id ? <p>{savedSection.acknowledged ? 'Timetable changes acknowledged. Snapshot saved.' : 'Timetable snapshot saved.'}</p> : null}</div>
      {baseline && <p>Snapshot saved <time dateTime={baseline.savedOn}>{baseline.savedOn}</time>.</p>}
      <p>{verified ? <>Timetable last verified: <time dateTime={verified}>{verified}</time>.</> :
        <>Catalogue last reviewed: <time dateTime={catalogueReviewed}>{catalogueReviewed}</time>. Timetable check date unavailable.</>}
        {' '}This compares the catalogue’s weekly slots, not a live timetable check.</p>
      {comparison.kind === 'unconfirmed' && (
        <p>{alternate
          ? 'Unconfirmed: the selected practical is not in the bundled catalogue comparison. Your saved snapshot has not changed.'
          : 'Unconfirmed: the same listing, its time or its room could not be confirmed in the current catalogue. This does not mean the section was cancelled.'}</p>
      )}
      {comparison.kind === 'no-baseline' && (
        <>
          <p>No earlier timetable was saved for this section. Save today’s catalogue snapshot to compare after a catalogue update. Your plan and credits stay unchanged.</p>
          {saved && <p>This replaces the snapshot for {saved.title}.</p>}
          <button type="button" className="btn" onClick={saveBaseline}>
            {saved ? 'Replace saved timetable snapshot' : 'Save timetable snapshot'}
          </button>
        </>
      )}
      {storageError && <p role="alert">{storageError === 'stale' ? 'The saved timetable changed in another tab. Reload this page before acknowledging.' : 'Could not save the timetable snapshot on this device.'}</p>}
      {comparison.kind === 'same' && <p>No timetable differences from your saved snapshot.</p>}
      {comparison.kind === 'changed' && (
        <>
          <strong>Saved snapshot</strong>
          <SlotList slots={comparison.before} />
          <strong>Current catalogue</strong>
          <SlotList slots={comparison.after} />
          <button type="button" className="btn" onClick={saveBaseline}>Acknowledge timetable changes</button>
        </>
      )}
      {link && <p><a href={link} target="_blank" rel="noreferrer">{linkLabel}</a></p>}
    </>
  );
}
