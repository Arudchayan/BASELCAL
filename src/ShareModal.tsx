import { OptionalPanel } from './OptionalPanel';
import { useStartTerm } from './startTermContext';
import { semestersFor } from './semesterCalendar';
import { lazy, useMemo, useRef, useState } from 'react';
import { buildShareUrl, isShareUrlTooLong, MAX_SHARE_URL_LENGTH } from './share';
import { courseFullLabel } from './courseLabel';
import type { ProgrammeId } from './degrees/types';
import type { PlanState } from './types';
import type { CompletedCourses } from './planStorage';
import { useFocusTrap } from './useFocusTrap';

const QRCodeSVG = lazy(() => import('qrcode.react').then(({ QRCodeSVG }) => ({ default: QRCodeSVG })));

interface ShareModalProps {
  plan: PlanState;
  programmeId: ProgrammeId;
  admissionTarget: number;
  onClose: () => void;
  /** Fallback when the link would exceed MAX_SHARE_URL_LENGTH — downloads the full JSON instead. */
  onExportJson: (includeCompletion: boolean) => void;
  completed: CompletedCourses;
}

/**
 * Share dialog: previews the unsigned v1 blob (placements, allocations, Zulassungsbescheid).
 * Notes and wishlist stay in this browser — they are not in the link or JSON export.
 */
export default function ShareModal({
  plan,
  programmeId,
  admissionTarget,
  onClose,
  onExportJson,
  completed,
}: ShareModalProps) {
  const startTerm = useStartTerm();
  const [includeCompletion, setIncludeCompletion] = useState(false);
  const url = useMemo(
    () => buildShareUrl(plan, programmeId, admissionTarget, includeCompletion ? completed : undefined, startTerm),
    [admissionTarget, plan, programmeId, completed, includeCompletion, startTerm],
  );
  const tooLong = isShareUrlTooLong(url);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'manual' | null>(null);
  const copyRequest = useRef(0);
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: closeRef });

  const copyLink = async () => {
    const request = ++copyRequest.current;
    setCopyStatus(null);
    try {
      await navigator.clipboard.writeText(url);
      if (request === copyRequest.current) setCopyStatus('copied');
    } catch {
      if (request === copyRequest.current) setCopyStatus('manual');
    }
  };

  const sections = semestersFor(startTerm).map((sem) => {
    const courses = plan[sem.id] ?? [];
    const cp = courses.reduce((n, c) => n + (c.cp ?? 0), 0);
    return { sem, courses, cp };
  }).filter((section) => section.courses.length > 0);
  const totalCourses = sections.reduce((n, section) => n + section.courses.length, 0);
  const totalCp = sections.reduce((n, section) => n + section.cp, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="glass-panel share-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="share-modal-title" style={{ margin: 0, fontSize: 18 }}>
            Share plan
          </h2>
          <button ref={closeRef} type="button" className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <p className="micro" style={{ margin: 0 }}>
          This link carries <strong>{totalCourses} courses ({totalCp} CP)</strong> with their semester
          placements, credit allocations, and admission target. Personal notes and wishlist stay in
          this browser — they are not written into the link or the JSON file.
        </p>

        <label className="micro">
          <input type="checkbox" checked={includeCompletion} onChange={(event) => {
            setIncludeCompletion(event.target.checked);
            copyRequest.current++;
            setCopyStatus(null);
          }} />
          {tooLong ? 'Include completion in JSON instead' : 'Include completion in share link'}
        </label>

        <div className="share-cols">
          <div
            className="share-preview"
            role={sections.length ? 'region' : undefined}
            aria-label={sections.length ? 'Courses in this share' : undefined}
            tabIndex={sections.length ? 0 : undefined}
          >
            {sections.map(({ sem, courses, cp }) => (
              <div key={sem.id} style={{ marginBottom: 10 }}>
                <div className="micro" style={{ fontWeight: 700 }}>
                  {sem.title} — {courses.length} course{courses.length === 1 ? '' : 's'}, {cp} CP
                </div>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13 }}>
                  {courses.map((course) => (
                    <li key={course.id}>
                      {courseFullLabel(course)}
                      {course.allocatedModule && course.allocatedModule !== course.module && (
                        <span className="micro"> → {course.allocatedModule}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="share-side">
            {tooLong ? (
              <>
                <p className="micro" style={{ margin: 0 }}>
                  This plan is too long for a share link ({url.length.toLocaleString()} characters —
                  links over {MAX_SHARE_URL_LENGTH.toLocaleString()} get truncated by some browsers
                  and chat apps, and the QR code would be unscannable). Send the JSON file instead
                  — same v1 blob as the link (plan, programme, admission target, unofficial disclaimer).
                </p>
                <button type="button" className="btn" onClick={() => onExportJson(includeCompletion)}>
                  Download plan JSON
                </button>
              </>
            ) : (
              <>
                <div style={{ background: '#fff', padding: 10, borderRadius: 8 }}>
                  <OptionalPanel name="QR code">
                    <QRCodeSVG value={url} size={150} bgColor="#ffffff" fgColor="#000000" aria-label="QR code for the share link" />
                  </OptionalPanel>
                </div>
                <button type="button" className="btn" onClick={() => void copyLink()}>
                  Copy link
                </button>
                <div className="share-copy-feedback">
                  <p className="micro" role="status" aria-atomic="true" style={{ margin: 0 }}>
                    {copyStatus === 'copied' ? 'Share link copied.' : copyStatus === 'manual'
                      ? 'Copy unavailable. Select and copy the link manually:' : ''}
                  </p>
                  {copyStatus === 'manual' && (
                    <input
                      readOnly
                      value={url}
                      aria-label="Copy this share link manually"
                      onFocus={(e) => e.target.select()}
                      onClick={(e) => e.currentTarget.select()}
                      style={{ width: '100%', fontSize: 11 }}
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
