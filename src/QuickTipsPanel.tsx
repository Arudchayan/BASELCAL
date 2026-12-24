import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X } from 'lucide-react';
import { getPackRules } from './degrees/registry';
import { useProgramme } from './programmeContext';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';
import { TIP_TOPICS, isTipTopic, matchTipTopic, tipResponse, type TipTopic } from './quickTipsTopic';
import type { QuickTipsProps } from './QuickTips';

export default function QuickTipsPanel({ admissionTarget, grandTotal, isOpen, setIsOpen, openerRef }: QuickTipsProps & {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  openerRef: RefObject<HTMLButtonElement | null>;
}) {
  const { programmeId } = useProgramme();
  const packRules = getPackRules(programmeId);
  const dialogRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { active: isOpen, onEscape: () => setIsOpen(false) });
  const [messages, setMessages] = useState<{ sender: 'bot' | 'user'; text: string }[]>([
    { sender: 'bot', text: 'Quick tips (keyword matcher, not AI). Choose a topic or ask about ML, Math, Admission (Auflagen), Electives, Thesis, or Total requirements.' },
  ]);
  const [input, setInput] = useState('');
  const [topic, setTopic] = useState<TipTopic | ''>('');
  useLayoutEffect(() => {
    const history = historyRef.current;
    if (isOpen && history) history.scrollTop = history.scrollHeight;
  }, [isOpen, messages.length]);

  const reply = (msg: string, selected: TipTopic | null) => {
    setMessages(prev => [...prev, { sender: 'user', text: msg }, { sender: 'bot', text: tipResponse(selected, admissionTarget, grandTotal, packRules) }]);
  };
  const handleSend = () => {
    const msg = input.trim();
    if (!msg) return;
    setInput('');
    reply(msg, matchTipTopic(msg));
  };

  return (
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
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSend()}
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
            <div style={{ padding: '0 16px 12px', display: 'flex', gap: 8 }}>
              <select
                aria-label="Choose a tip topic"
                value={topic}
                onChange={e => setTopic(isTipTopic(e.target.value) ? e.target.value : '')}
                style={{ flex: 1, minWidth: 0 }}
              >
                <option value="">Choose topic…</option>
                {TIP_TOPICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <button type="button" className="btn" disabled={!topic} onClick={() => {
                if (topic) reply(TIP_TOPICS.find(([id]) => id === topic)?.[1] ?? topic, topic);
              }}>Get tip</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
  );
}
