import { useEffect, useRef, useState } from 'react';

export default function OfflineStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const attempt = useRef<(() => void) | null>(null);
  const requestedWorker = useRef<ServiceWorker | null>(null);
  const reloading = useRef(false);

  useEffect(() => {
    function sync() { setOffline(!navigator.onLine); }
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let disposed = false;
    let cleanup = () => {};
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((registration) => {
      if (disposed) return;
      const workers = new Set<ServiceWorker>();
      function sync() {
        const controller = navigator.serviceWorker.controller;
        setWaiting(controller ? registration.waiting : null);
        // A timed-out activation may still complete. Offer an explicit reload,
        // never reload automatically from a late event after cleanup.
        if (controller && controller === requestedWorker.current && !attempt.current) {
          requestedWorker.current = null;
          setReloadRequired(true);
          setMessage('Update activated. Reload when you are ready.');
        }
      }
      function watch() {
        const worker = registration.installing;
        if (worker && !workers.has(worker)) {
          workers.add(worker);
          worker.addEventListener('statechange', sync);
        }
        sync();
      }
      function check() {
        if (document.visibilityState === 'visible' && navigator.onLine) {
          void registration.update().catch(() => {});
        }
      }
      registration.addEventListener('updatefound', watch);
      navigator.serviceWorker.addEventListener('controllerchange', sync);
      document.addEventListener('visibilitychange', check);
      window.addEventListener('online', check);
      cleanup = () => {
        for (const worker of workers) worker.removeEventListener('statechange', sync);
        registration.removeEventListener('updatefound', watch);
        navigator.serviceWorker.removeEventListener('controllerchange', sync);
        document.removeEventListener('visibilitychange', check);
        window.removeEventListener('online', check);
      };
      watch();
    }).catch(() => {
      if (!disposed) setMessage('Offline setup did not finish. Reload while online to try again.');
    });
    return () => {
      disposed = true;
      attempt.current?.();
      requestedWorker.current = null;
      cleanup();
    };
  }, []);

  function update() {
    if (attempt.current || reloading.current || (!waiting && !reloadRequired)) return;
    const dialogOpen = () => !!document.querySelector('[aria-modal="true"], dialog[open]');
    if (dialogOpen()) {
      setMessage('Finish or close the open dialog before reloading to update.');
      return;
    }
    const reload = () => {
      reloading.current = true;
      window.location.reload();
    };
    if (reloadRequired) { reload(); return; }
    if (!waiting) return;

    const target = waiting;
    const serviceWorker = navigator.serviceWorker;
    const channel = new MessageChannel();
    let timer: number | undefined;
    let accepted = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      serviceWorker.removeEventListener('controllerchange', activated);
      channel.port1.onmessage = null;
      channel.port1.close();
      if (attempt.current === cleanup) attempt.current = null;
    };
    const stop = (detail: string, mayActivate = false) => {
      if (attempt.current !== cleanup) return;
      cleanup();
      if (!mayActivate) requestedWorker.current = null;
      setPending(false);
      setMessage(detail);
    };
    function activated() {
      if (attempt.current !== cleanup || serviceWorker.controller !== target) return;
      cleanup();
      requestedWorker.current = null;
      setPending(false);
      if (dialogOpen()) {
        setReloadRequired(true);
        setMessage('Update activated. Finish or close the open dialog, then reload when ready.');
      } else {
        reload();
      }
    }
    attempt.current = cleanup;
    requestedWorker.current = target;
    setPending(true);
    setMessage('Requesting update…');
    serviceWorker.addEventListener('controllerchange', activated);
    timer = window.setTimeout(() => stop('The update did not respond. Try again.', true), 5000);
    channel.port1.onmessage = (event) => {
      if (attempt.current !== cleanup || accepted) return;
      if (!event.data?.accepted) {
        stop('Close other BaselCal tabs before reloading to update.');
        return;
      }
      accepted = true;
      window.clearTimeout(timer);
      channel.port1.onmessage = null;
      channel.port1.close();
      setMessage('Activating update…');
      timer = window.setTimeout(() => stop('The update did not activate. Try again.', true), 10000);
      activated();
    };
    try {
      target.postMessage('baselcal-activate-update', [channel.port2]);
    } catch {
      channel.port2.close();
      stop('Could not request the update. Try again.');
    }
  }

  if (!offline && !waiting && !message && !pending && !reloadRequired) return null;
  return (
    <div className="offline-status" aria-label="Connection and updates">
      <div role="status">
        {offline && <p>Offline · Your saved plan is available. Map tiles and live UniCal lookups are unavailable.</p>}
        {waiting && <p>A BaselCal update is ready.</p>}
        {message && <p>{message}</p>}
      </div>
      {(waiting || pending || reloadRequired) && <button type="button" aria-disabled={pending || undefined} onClick={update}>Reload to update</button>}
    </div>
  );
}
