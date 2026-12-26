import { useRef } from 'react';
import { courseById } from './planStorage';
import { courseFullLabel } from './courseLabel';
import type { Course } from './types';
import { useFocusTrap } from './useFocusTrap';

export interface ImportReportData {
  kept: { semTitle: string; courses: Course[] }[];
  droppedIds: string[];
  duplicateIds: string[];
  summary: string;
  status: string;
  caveats: string[];
}

interface ImportReportModalProps {
  report: ImportReportData;
  onClose: () => void;
}

/**
 * Itemised result of a plan-file import: exactly what was kept per semester,
 * which references were dropped as unknown, and which placements were skipped
 * as duplicates — replacing the old single-alert summary wall.
 */
export function ImportReportModal({ report, onClose }: ImportReportModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: closeRef });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-report-title"
        aria-describedby="import-report-summary"
        className="glass-panel share-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="import-report-title" style={{ margin: 0, fontSize: 18 }}>
            Plan imported
          </h2>
          <button ref={closeRef} type="button" className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <p id="import-report-summary" className="micro" style={{ margin: 0 }}>
          <strong>{report.summary}</strong> {report.status}
        </p>
        {report.caveats.length > 0 && (
          <p className="micro" style={{ margin: 0 }}>
            Check: {report.caveats.join('; ')}.
          </p>
        )}

        <ImportDetails report={report} />
      </div>
    </div>
  );
}

export function ImportDetails({ report, removed }: { report: ImportReportData; removed?: Course[] }) {
  const keptCount = report.kept.reduce((n, section) => n + section.courses.length, 0);
  return (
    <section
      className="share-preview"
      aria-label="Import details"
      tabIndex={0}
      style={{ minHeight: 98, overflowY: 'auto', overflowWrap: 'anywhere', background: 'var(--bg-primary)', padding: 12, borderRadius: 8 }}
    >
      {removed && removed.length > 0 && (
        <>
          <h3 className="micro" style={{ fontWeight: 700, margin: '0 0 4px' }}>
            Removed from your board — {removed.length}
          </h3>
          <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 13 }}>
            {removed.map(course => <li key={course.id}>{courseFullLabel(course)}</li>)}
          </ul>
        </>
      )}
      <h3 className="micro" style={{ fontWeight: 700, margin: '0 0 4px' }}>
        Kept — {keptCount} course{keptCount === 1 ? '' : 's'}
      </h3>
      {report.kept.length === 0 ? (
        <p className="micro" style={{ margin: '0 0 10px' }}>
          The file contains an empty board.
        </p>
      ) : (
        report.kept.map((section) => (
          <div key={section.semTitle} style={{ marginBottom: 10 }}>
            <div className="micro" style={{ fontWeight: 700 }}>
              {section.semTitle} — {section.courses.length} course{section.courses.length === 1 ? '' : 's'}
            </div>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13 }}>
              {section.courses.map((course) => (
                <li key={course.id}>{courseFullLabel(course)}</li>
              ))}
            </ul>
          </div>
        ))
      )}

      <h3 className="micro" style={{ fontWeight: 700, margin: '0 0 4px' }}>
        Dropped unknown references — {report.droppedIds.length}
      </h3>
      {report.droppedIds.length === 0 ? (
        <p className="micro" style={{ margin: '0 0 10px' }}>
          None — every reference matched the catalog.
        </p>
      ) : (
        <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 13 }}>
          {report.droppedIds.map((id, index) => (
            <li key={index}>{id}</li>
          ))}
        </ul>
      )}

      <h3 className="micro" style={{ fontWeight: 700, margin: '0 0 4px' }}>
        Skipped duplicate placements — {report.duplicateIds.length}
      </h3>
      {report.duplicateIds.length === 0 ? (
        <p className="micro" style={{ margin: 0 }}>
          None.
        </p>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
          {report.duplicateIds.map((id, index) => (
            <li key={index}>{courseById(id) ? courseFullLabel(courseById(id)!) : id}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
