import { Component, Suspense, useId, useRef, useSyncExternalStore, type ReactNode } from 'react';

import { useFocusTrap } from './useFocusTrap';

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
  const notice = useRef<HTMLDivElement>(null);
  const description = useId();
  useFocusTrap(notice, { active: !!onClose, onEscape: onClose });
  return (
    <div ref={notice} role={onClose && 'dialog'} aria-modal={onClose && true}
      aria-label={onClose && name} aria-describedby={onClose && description}
      className={onClose ? 'optional-panel-notice optional-panel-notice--overlay' : 'optional-panel-notice'}>
      <p id={description} role={onClose ? undefined : 'status'}>{offline
        ? `${name} is unavailable offline. Reconnect to open it.`
        : `${name} could not load. Reload when you’re online to try again.`}</p>
      {onClose && <button type="button" className="btn btn--ghost" onClick={onClose}>Dismiss</button>}
    </div>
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
