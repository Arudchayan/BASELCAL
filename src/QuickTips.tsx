import { useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, Send, X } from 'lucide-react';
import { COURSES } from './courses';
import { getPackRules } from './degrees/registry';
import { useProgramme } from './programmeContext';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';

/** Keyword tip helper — not an LLM. Labeled honestly. */
export function QuickTips({
  admissionTarget,
  grandTotal,
}: {
  admissionTarget: number;
  grandTotal: number;
}) {
  const { programmeId } = useProgramme();
  const packRules = getPackRules(programmeId);
  const [isOpen, setIsOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, {
    active: isOpen,
    onEscape: () => setIsOpen(false),
  });
  const [messages, setMessages] = useState<{ sender: 'bot' | 'user'; text: string }[]>([
    {
      sender: 'bot',
      text: `Quick tips (keyword matcher, not AI). Ask about ML, Math, admission (${admissionTarget} CP Auflagen), or electives (exactly ${packRules.electives.target} CP).`,
    },
  ]);
  const [input, setInput] = useState('');
  useLayoutEffect(() => {
    const history = historyRef.current;
    if (isOpen && history) history.scrollTop = history.scrollHeight;
  }, [isOpen, messages.length]);

  const handleSend = () => {
    if (!input.trim()) return;
    const msg = input.trim();
    setMessages((prev) => [...prev, { sender: 'user', text: msg }]);
    setInput('');

    const lower = msg.toLowerCase();
    let response = 'Try keywords: ML, math, admission, electives, thesis.';
    if (lower.includes('machine learning') || lower.includes('ml') || lower.includes('ai')) {
      const mlCourses = COURSES.filter((c) => c.module.includes('Machine Learning')).slice(0, 3);
      response = `ML foundation picks: ${mlCourses.map((c) => c.title).join(', ')}. Min ${packRules.ml.target} CP in ML; foundations sum min ${packRules.foundationsSum.target}.`;
    } else if (lower.includes('math') || lower.includes('theory')) {
      const mathCourses = COURSES.filter((c) => c.module.includes('Math')).slice(0, 3);
      response = `Math picks: ${mathCourses.map((c) => c.title).join(', ')}.`;
    } else if (lower.includes('easy') || lower.includes('intro') || lower.includes('admission')) {
      response = `Admission (Auflagen) is student-specific. The current target is ${admissionTarget} CP (0 means none). Confirm against your Zulassungsbescheid.`;
    } else if (lower.includes('elective')) {
      response = `Electives must be exactly ${packRules.electives.target} CP. Overshoot fails validation.`;
    } else if (lower.includes('thesis')) {
      response = `Thesis block is exactly ${packRules.thesis.target} CP (Prep 6 + Thesis 30).`;
    } else if (lower.includes('total') || lower.includes('120') || lower.includes('148')) {
      response = `MSc total must be exactly ${packRules.mscTotal.target} CP; grand total (MSc + admission) is currently ${grandTotal} CP.`;
    }

    setMessages((prev) => [...prev, { sender: 'bot', text: response }]);
  };

  return (
    <>
      <motion.button
        ref={openerRef}
        whileHover={motionPrefs.reduceMotion ? undefined : { scale: 1.05 }}
        whileTap={motionPrefs.reduceMotion ? undefined : { scale: 0.96 }}
        onClick={() => setIsOpen(true)}
        aria-label="Open quick tips"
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

      <AnimatePresence onExitComplete={() => {
        const focused = document.activeElement;
        // Focus still inside the exiting dialog will be lost when it is removed.
        const focusIsLeaving = !focused?.isConnected || focused === document.body
          || focused === document.documentElement || dialogRef.current?.contains(focused);
        if (!isOpen && focusIsLeaving) {
          openerRef.current?.focus();
        }
      }}>
        {isOpen && (
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, y: motionPrefs.y(40) }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: motionPrefs.y(40) }}
            transition={motionPrefs.fade}
            className="glass-panel tips-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Quick tips"
            style={{
              position: 'fixed',
              bottom: 24,
              right: 24,
              width: 360,
              maxWidth: 'calc(100vw - 32px)',
              height: 500,
              maxHeight: '70vh',
              zIndex: 200,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '14px 16px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h3 style={{ fontSize: 14, margin: 0, color: 'var(--text-primary)' }}>Quick Tips</h3>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Keyword helper — not an AI model</div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close tips"
                className="btn btn--quiet"
                style={{ cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <div ref={historyRef} role="log" aria-label="Tip conversation" aria-live="polite" tabIndex={0}
              className="tips-history" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {messages.map((m, i) => (
                <div
                  key={i}
                  style={{
                    flexShrink: 0,
                    alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                    background: m.sender === 'user' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                    border: m.sender === 'user' ? 'none' : '1px solid var(--border-subtle)',
                    color: m.sender === 'user' ? 'var(--on-accent)' : 'var(--text-primary)',
                    padding: '10px 12px',
                    borderRadius: 10,
                    maxWidth: '85%',
                    fontSize: 12.5,
                    lineHeight: 1.5,
                  }}
                >
                  {m.text}
                </div>
              ))}
            </div>
            <div
              style={{
                padding: '12px 16px',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                gap: 8,
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Ask about ML, electives…"
                aria-label="Tip question"
                style={{ flex: 1, padding: '9px 12px', borderRadius: 8 }}
              />
              <button
                onClick={handleSend}
                aria-label="Send tip question"
                className="btn btn--primary"
                style={{ padding: '0 12px' }}
              >
                <Send size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
