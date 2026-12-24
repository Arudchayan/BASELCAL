import { useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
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
  const submitting = useRef(false);
  const dialogRef = useRef<HTMLFormElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { onEscape: onClose });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({} as { ok?: boolean; error?: string; config?: unknown }));
      if (!response.ok || !data.ok) {
        setError(
          data.error
          || (response.status === 401 ? 'Invalid login' : 'Owner login is only available on the hosted site.'),
        );
        return;
      }
      onUnlocked(data.config ?? null);
    } catch {
      setError('Could not reach the login service.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={motionPrefs.fade}
      className="login-backdrop"
      onClick={onClose}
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
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close login">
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
