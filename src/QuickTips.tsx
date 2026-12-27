import { useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X } from 'lucide-react';
import { getPackRules } from './degrees/registry';
import { useProgramme } from './programmeContext';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';
import { TIP_TOPICS, matchTipTopic, tipResponse, type TipTopic } from './quickTipsTopic';
import './quick-tips.css';

export function QuickTips({ admissionTarget, grandTotal }: { admissionTarget: number; grandTotal: number }) {
  const [isOpen, setIsOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const { programmeId } = useProgramme();
  const packRules = getPackRules(programmeId);
  const dialogRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { active: isOpen, onEscape: () => setIsOpen(false) });
  const [messages, setMessages] = useState<{ sender: 'bot' | 'user'; text: string }[]>([
    { sender: 'bot', text: 'Quick tips (keyword matcher, not AI). Choose a topic or ask.' },
  ]);
  const [input, setInput] = useState('');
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
    <>
      <motion.button
        ref={openerRef}
        whileHover={motionPrefs.reduceMotion ? undefined : { scale: 1.05 }}
        whileTap={motionPrefs.reduceMotion ? undefined : { scale: 0.96 }}
        onClick={() => setIsOpen(true)}
        aria-label="Open quick tips"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="quick-tips-opener no-print"
      >
        <MessageCircle size={22} /><span>Quick tips</span>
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
            className="glass-panel tips-panel quick-tips-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Quick tips"

          >
            <div
              className="quick-tips-header"
            >
              <div>
                <h3>Quick Tips</h3>
                <div className="quick-tips-subtitle">Keyword helper — not an AI model</div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close tips"
                className="btn btn--quiet"
              >
                <X size={18} />
              </button>
            </div>
            <div ref={historyRef} role="log" aria-label="Tip conversation" aria-live="polite" tabIndex={0}
              className="tips-history">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`quick-tip-message quick-tip-message--${m.sender}`}
                >
                  {m.text}
                </div>
              ))}
            </div>
            <div
              className="quick-tips-compose"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSend()}
                placeholder="Ask about ML, electives…"
                aria-label="Tip question"
              />
              <button
                onClick={handleSend}
                aria-label="Send tip question"
                className="btn btn--primary"
              >
                Send
              </button>
            </div>
            <div className="quick-tips-choice" role="group" aria-label="Choose a tip topic">
              {TIP_TOPICS.map(([id, label]) => (
                <button key={id} type="button" className="btn" onClick={() => reply(label, id)}>{label}</button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
