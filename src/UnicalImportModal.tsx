import { useRef, useState } from 'react';
import { courseFullLabel } from './courseLabel';
import { mapEventIdsToCourses, parseUnicalUrl, type UnicalResolvedEvent } from './unical';
import {
  applyResolvedSchedules,
  selectUnicalCourses,
  enrichmentSummary,
  resolveUnicalEvents,
} from './unicalApply';
import type { Course, PlanState } from './types';
import { laterUnicalPlacement } from './unicalSelection';
import { useFocusTrap } from './useFocusTrap';

export type UnicalImportResult = {
  courses: Course[];
  unknownIds: string[];
  ambiguousIds: string[];
  /** Matched courses whose dates/times were updated from UniCal. */
  enrichedCount: number;
  warning?: string;
};

interface UnicalImportModalProps {
  plan: PlanState;
  onClose: () => void;
  onApply: (result: UnicalImportResult) => void;
}

/**
 * Guide + paste dialog for UniCal calendar links. Matched courses replace Sem 1
 * after confirm in the parent; date ranges are enriched via /api/unical-resolve
 * when available.
 */
export function UnicalImportModal({ plan, onClose, onApply }: UnicalImportModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const previewVersion = useRef(0);
  const planRef = useRef(plan);
  planRef.current = plan;
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<{
    version: number;
    result: Omit<UnicalImportResult, 'enrichedCount'>;
    events: UnicalResolvedEvent[];
    selectedIds: Set<string>;
  } | null>(null);
  const preview = match?.result;
  const eligibleCourses = preview?.courses.filter(course => !laterUnicalPlacement(course, plan)) ?? [];
  const { courses: selectedCourses, enrichedCount } = match
    ? selectUnicalCourses(eligibleCourses, match.selectedIds, match.events)
    : { courses: [], enrichedCount: 0 };
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: inputRef });

  const changeLink = (next: string) => {
    // An input edit invalidates both a displayed match and any pending resolver.
    previewVersion.current += 1;
    setValue(next);
    setMatch(null);
    setError(null);
    setBusy(false);
  };

  const runParse = async () => {
    if (busy) return;
    const version = ++previewVersion.current;
    setError(null);
    setMatch(null);
    const parsed = parseUnicalUrl(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    try {
      const mapped = mapEventIdsToCourses(parsed.eventIds);
      if (mapped.matched.length === 0 && mapped.unknownIds.length === 0 && mapped.ambiguous.length === 0) {
        setError('No event ids could be matched.');
        return;
      }
      const resolve = await resolveUnicalEvents(parsed.eventIds);
      if (version !== previewVersion.current) return;
      setMatch({
        version,
        events: resolve.events,
        selectedIds: new Set(mapped.matched.filter(course => !laterUnicalPlacement(course, planRef.current)).map(course => course.id)),
        result: {
          courses: applyResolvedSchedules(mapped.matched, resolve.events),
          unknownIds: mapped.unknownIds,
          ambiguousIds: mapped.ambiguous.map((a) => a.vvId),
          warning: resolve.error,
        },
      });
    } finally {
      if (version === previewVersion.current) setBusy(false);
    }
  };

  const selectCourses = (ids: (current: Set<string>) => Set<string>) => {
    setMatch(current => current?.version === previewVersion.current ? { ...current, selectedIds: ids(current.selectedIds) } : current);
  };
  const apply = () => {
    if (!match || match.version !== previewVersion.current || selectedCourses.length === 0) return;
    onApply({ ...match.result, courses: selectedCourses, enrichedCount });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unical-import-title"
        className="glass-panel share-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="unical-import-title" style={{ margin: 0, fontSize: 18 }}>
            Import UniCal link
          </h2>
          <button ref={closeRef} type="button" className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="share-preview">
          <div className="micro" style={{ fontWeight: 700, marginBottom: 6 }}>
            How to get your link
          </div>
          <ol style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
            <li>
              Open the{' '}
              <a href="https://vorlesungsverzeichnis.unibas.ch" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)' }}>
                Vorlesungsverzeichnis
              </a>{' '}
              and add your courses (or open them from your enrolment).
            </li>
            <li>
              On a course page, use the UniCal / calendar action so events land in{' '}
              <a href="https://unical.unibas.ch" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)' }}>
                UniCal
              </a>
              .
            </li>
            <li>
              In UniCal open <strong>Calendar</strong>, <strong>Timetable</strong>, or{' '}
              <strong>Downloads</strong> — the address bar should contain <span className="mono">?e=…</span> with
              your event ids.
            </li>
            <li>Copy that full URL and paste it below. Choose the matched courses to fill Sem 1.</li>
          </ol>
        </div>

        <label className="micro" htmlFor="unical-url-input" style={{ fontWeight: 700 }}>
          UniCal URL
        </label>
        <textarea
          id="unical-url-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'unical-url-error' : undefined}
          ref={inputRef}
          value={value}
          onChange={(e) => changeLink(e.target.value)}
          rows={3}
          placeholder="https://unical.unibas.ch/calendar?e=00302796,00302775,…"
          style={{
            width: '100%',
            resize: 'vertical',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            padding: 10,
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
          }}
        />

        {error && (
          <p id="unical-url-error" className="micro" style={{ color: 'var(--bad)', margin: 0 }} role="alert">
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--primary" onClick={() => void runParse()} disabled={!value.trim()} aria-disabled={busy}>
            {busy ? 'Matching…' : 'Preview match'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={apply}
            disabled={selectedCourses.length === 0}
          >
            Replace Sem 1
          </button>
        </div>

        <div
          className={preview ? 'share-preview' : undefined}
          role={preview ? 'region' : undefined}
          aria-label={preview ? 'UniCal match results' : undefined}
          tabIndex={preview ? 0 : undefined}
          style={preview ? { marginTop: 8 } : busy ? undefined : { position: 'absolute' }}
        >
          <p className="micro" role="status" aria-atomic="true" style={{ margin: preview ? '0 0 8px' : 0 }}>
            {busy ? 'Matching UniCal courses…' : preview ? (
              <>
                <strong>
                  {preview.courses.length} course{preview.courses.length === 1 ? '' : 's'} matched
                </strong>
                {` · ${selectedCourses.length} of ${preview.courses.length} selected`}
                {enrichmentSummary(enrichedCount, selectedCourses.length)}
                {eligibleCourses.length < preview.courses.length && ` · ${preview.courses.length - eligibleCourses.length} excluded (later placement kept)`}
                {preview.warning ? ` · ${preview.warning}` : ''}
              </>
            ) : null}
          </p>
          {preview && (
            <>
              {preview.courses.length > 0 ? (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <button type="button" className="btn btn--ghost" disabled={eligibleCourses.length === 0} onClick={() => selectCourses(() => new Set(eligibleCourses.map(course => course.id)))}>Select all</button>
                    <button type="button" className="btn btn--ghost" disabled={eligibleCourses.length === 0} onClick={() => selectCourses(() => new Set())}>Select none</button>
                  </div>
                  <ul style={{ margin: '0 0 10px', paddingLeft: 0, fontSize: 13, listStyle: 'none' }} aria-label="Matched courses">
                    {preview.courses.map((c) => {
                      const later = laterUnicalPlacement(c, plan);
                      return (
                        <li key={c.id}>
                          <label style={{ display: 'flex', alignItems: 'start', gap: 8, padding: '5px 0', cursor: 'pointer' }}>
                            <input type="checkbox" disabled={!!later} checked={!later && (match?.selectedIds.has(c.id) ?? false)} onChange={e => {
                              const checked = e.target.checked;
                              selectCourses(current => {
                                const next = new Set(current);
                                if (checked) next.add(c.id); else next.delete(c.id);
                                return next;
                              });
                            }} />
                            <span>{courseFullLabel(c)}{later && <small> · {plan[later].some(other => other.id === c.id) ? 'Already planned' : 'Variant already planned'} in Sem {later.slice(1)} (kept)</small>}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="micro">No catalog matches — nothing will be applied.</p>
              )}
              {preview.unknownIds.length > 0 && (
                <>
                  <div className="micro" style={{ fontWeight: 700 }}>
                    Unknown VV ids — {preview.unknownIds.length}
                  </div>
                  <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 13 }}>
                    {preview.unknownIds.map((id) => (
                      <li key={id}>{id}</li>
                    ))}
                  </ul>
                </>
              )}
              {preview.ambiguousIds.length > 0 && (
                <>
                  <div className="micro" style={{ fontWeight: 700 }}>
                    Ambiguous VV ids (skipped) — {preview.ambiguousIds.length}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                    {preview.ambiguousIds.map((id) => (
                      <li key={id}>{id}</li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
