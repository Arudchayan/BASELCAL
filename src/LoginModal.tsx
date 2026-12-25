import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { motion, useIsPresent } from 'framer-motion';
import { Lock, X } from 'lucide-react';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';

export function LoginModal({
  onClose,
  onUnlocked,
}: {
  onClose: () => void;
  onUnlocked: (config: unknown) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // null = ready, controller = active attempt, undefined = dismissed.
  const attempt = useRef<AbortController | null | undefined>(null);
  const present = useIsPresent();
  const cancel = () => {
    attempt.current?.abort();
    attempt.current = undefined;
  };
  const close = () => { cancel(); onClose(); };
  useLayoutEffect(() => {
    if (present) { attempt.current = null; setBusy(false); setError(''); }
    return cancel;
  }, [present]);
  const dialogRef = useRef<HTMLFormElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { onEscape: close });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (attempt.current !== null) return;
    const controller = new AbortController();
    const { signal } = controller;
    attempt.current = controller;
    setBusy(true);
    setError('');
    try {
      const { unlock } = await import('./loginUnlock');
      if (signal.aborted) return;
      const result = await unlock(username, password, signal);
      if (signal.aborted) return;
      if ('error' in result) { setError(result.error); return; }
      onUnlocked(result.config);
    } catch {
      if (!signal.aborted) setError('Could not reach the login service.');
    } finally {
      if (!signal.aborted) {
        attempt.current = null;
        setBusy(false);
      }
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={motionPrefs.fade}
      className="login-backdrop"
      onClick={close}
    >
      <motion.form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        aria-describedby="login-description"
        initial={{ opacity: 0, y: motionPrefs.y(12) }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: motionPrefs.y(12) }}
        transition={motionPrefs.fade}
        className="glass-panel login-card"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void submit(event)}
      >
        <div className="login-card__head">
          <div>
            <h2 id="login-title">Owner login</h2>
            <p id="login-description">Public visitors keep the sandbox. This unlocks the private overlay.</p>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close login">
            <X size={16} />
          </button>
        </div>
        <label>
          Username
          <input
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <div className="login-card__actions">
          <p className="login-card__error" role="alert" aria-atomic="true">{error}</p>
          <button type="submit" className="btn btn--primary" aria-disabled={busy}>
            <Lock size={14} /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
