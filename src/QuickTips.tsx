import { lazy, Suspense, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { useMotionPrefs } from './useMotionPrefs';

export type QuickTipsProps = { admissionTarget: number; grandTotal: number };
const QuickTipsPanel = lazy(() => import('./QuickTipsPanel'));

/** The local keyword helper is loaded only when the learner opens it. */
export function QuickTips(props: QuickTipsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const motionPrefs = useMotionPrefs();
  return (
    <>
      <motion.button
        ref={openerRef}
        whileHover={motionPrefs.reduceMotion ? undefined : { scale: 1.05 }}
        whileTap={motionPrefs.reduceMotion ? undefined : { scale: 0.96 }}
        onClick={() => { setOpened(true); setIsOpen(true); }}
        aria-label="Open quick tips"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onKeyDown={event => { if (event.key === 'Escape') setIsOpen(false); }}
        style={{
          position: 'fixed',
          bottom: '32px',
          right: '32px',
          width: '52px',
          height: '52px',
          borderRadius: '12px',
          background: 'var(--accent-primary)',
          color: 'var(--on-accent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: 'none',
          cursor: 'pointer',
          boxShadow: '0 6px 20px -6px var(--accent-glow)',
          zIndex: 100,
        }}
      >
        <MessageCircle size={22} />
      </motion.button>

      {opened && (
        <Suspense fallback={isOpen ? <p role="status" style={{ position: 'fixed', bottom: 88, right: 32, zIndex: 200 }}>Loading quick tips…</p> : null}>
          <QuickTipsPanel {...props} isOpen={isOpen} setIsOpen={setIsOpen} openerRef={openerRef} />
        </Suspense>
      )}
    </>
  );
}
