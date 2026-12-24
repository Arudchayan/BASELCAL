import { useRef } from 'react';
import type { PrerequisiteHint } from './prerequisites';

export function PrerequisiteHints({ hints, onDismiss }: {
  hints?: readonly PrerequisiteHint[];
  onDismiss?: () => void;
}) {
  const heading = useRef<HTMLDetailsElement>(null);
  if (!hints?.length) return null;
  return <details ref={heading} className="prerequisite-hints" style={{ marginTop: 8, fontSize: 12 }}>
    <summary title={hints.map(hint => hint.message).join(' ')} style={{ cursor: 'pointer' }}>Course order hint{hints.length > 1 ? 's' : ''}</summary>
    <ul>{hints.map(hint => <li key={hint.referenceId} title={hint.message}>{hint.message}</li>)}</ul>
    <p>Catalogue text: <q>{hints[0].quote}</q></p>
    <p>Advisory only. Check VV for the original wording.</p>
    <button type="button" onClick={(event) => {
      const container = heading.current?.parentElement?.closest('[role=dialog], [data-rfd-draggable-id]');
      const next = [...(container?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(button => !button.disabled && !heading.current?.contains(button));
      if (next && next !== event.currentTarget) next.focus();
      onDismiss?.();
    }}>Dismiss course order hints</button>
  </details>;
}
