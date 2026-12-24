import { lazy, Suspense, useRef } from 'react';
import type { TimetableChangesProps } from './TimetableChangesBody';

const TimetableChangesBody = lazy(() => import('./TimetableChangesBody'));

export function TimetableChanges(props: TimetableChangesProps) {
  const summaryRef = useRef<HTMLElement>(null);
  return (
    <details>
      <summary ref={summaryRef}>Timetable changes</summary>
      <Suspense fallback={<p role="status">Loading timetable comparison…</p>}>
        <TimetableChangesBody {...props} summaryRef={summaryRef} />
      </Suspense>
    </details>
  );
}
