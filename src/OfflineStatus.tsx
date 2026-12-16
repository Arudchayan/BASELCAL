import { useEffect, useState } from 'react';

export default function OfflineStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [message, setMessage] = useState('');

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
        setWaiting(navigator.serviceWorker.controller ? registration.waiting : null);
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
    return () => { disposed = true; cleanup(); };
  }, []);

  function update() {
    if (!waiting) return;
    if (document.querySelector('[aria-modal="true"]')) {
      setMessage('Finish or close the open dialog before reloading to update.');
      return;
    }
    const channel = new MessageChannel();
    const serviceWorker = navigator.serviceWorker;
    const reload = () => window.location.reload();
    serviceWorker.addEventListener('controllerchange', reload, { once: true });
    const stop = (detail: string) => {
      serviceWorker.removeEventListener('controllerchange', reload);
      channel.port1.close();
      setMessage(detail);
    };
    const timer = window.setTimeout(() => stop('The update did not respond. Try again.'), 5000);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      channel.port1.close();
      if (!event.data?.accepted) stop('Close other BaselCal tabs before reloading to update.');
    };
    waiting.postMessage('baselcal-activate-update', [channel.port2]);
  }

  if (!offline && !waiting && !message) return null;
  return (
    <div className="offline-status" aria-label="Connection and updates">
      <div role="status">
        {offline && <p>Offline · Your saved plan is available. Map tiles and live UniCal lookups are unavailable.</p>}
        {waiting && <p>A BaselCal update is ready.</p>}
        {message && <p>{message}</p>}
      </div>
      {waiting && <button type="button" onClick={update}>Reload to update</button>}
    </div>
  );
}
