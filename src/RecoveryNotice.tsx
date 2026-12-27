import { useState } from 'react';
import type { ProgrammeId } from './degrees/types';
import { readRecovery } from './planStorage';

export function RecoveryNotice({ programmeId }: { programmeId: ProgrammeId }) {
  const [copies] = useState(() => readRecovery(programmeId));
  if (!copies.length) return null;
  return (
    <aside className="glass-panel no-print" style={{ padding: 16, marginBottom: 12 }} aria-label="Plan recovery">
      <p role="status">Part or all of a saved plan could not be restored. Download the original for repair before signing out or clearing browser data. It may contain private schedule details.</p>
      {copies.map((raw, index) => (
        <button key={index} className="btn btn--ghost" type="button" onClick={() => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(new Blob([raw], { type: 'application/octet-stream' }));
          link.download = `baselcal-recovery-${index + 1}.txt`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }}>
          Download unreadable plan{copies.length > 1 && ` ${index + 1}`}
        </button>
      ))}
    </aside>
  );
}
