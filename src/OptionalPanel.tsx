import { Component, Suspense, useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

type Props = { name: string; onClose?: () => void; allowOffline?: boolean; children: ReactNode };

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

function PanelNotice({ name, onClose, offline }: Omit<Props, 'children'> & { offline: boolean }) {
  const description = useId();
  const notice = useRef<HTMLDialogElement>(null);
  const modal = !!onClose;
  useLayoutEffect(() => {
    const dialog = notice.current;
    if (!modal || !dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      opener?.focus();
      // The mobile More opener can become hidden while the notice is open.
      if (document.activeElement === document.body || document.activeElement !== opener) {
        document.querySelector<HTMLElement>('[aria-label="View mode"] [aria-pressed="true"]')?.focus();
      }
    };
  }, [modal]);
  const message = offline
    ? `${name} is unavailable offline. Reconnect to open it.`
    : `${name} could not load. Reload when you’re online to try again.`;
  if (!onClose) return <div className="optional-panel-notice"><p role="status">{message}</p></div>;
  return (
    <dialog ref={notice} className="optional-panel-notice optional-panel-notice--overlay"
      aria-label={name} aria-describedby={description}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        event.preventDefault();
        event.currentTarget.querySelector('button')?.focus();
      }}>
      <p id={description}>{message}</p>
      <button type="button" className="btn btn--ghost" onClick={onClose}>Dismiss</button>
    </dialog>
  );
}

class OptionalPanelBoundary extends Component<Omit<Props, 'name' | 'onClose'> & { fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Optional chunks must never send the rest of the planner to its reset screen. */
export function OptionalPanel({ name, onClose, children, allowOffline }: Props) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (!online && !allowOffline) return <PanelNotice name={name} onClose={onClose} offline />;
  return (
    <OptionalPanelBoundary fallback={<PanelNotice name={name} onClose={onClose} offline={!online} />}>
      <Suspense fallback={<p className="micro" role="status">Loading {name.toLowerCase()}…</p>}>
        {children}
      </Suspense>
    </OptionalPanelBoundary>
  );
}
