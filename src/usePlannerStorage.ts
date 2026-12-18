import { useCallback, useRef, useState } from 'react';

const initialStorageFlags = { plan: true, theme: true, notes: true, shortlist: true, admission: true, completed: true, startTerm: true };
export type ReportStorage = (key: keyof typeof initialStorageFlags, ok: boolean) => void;

export function usePlannerStorage(): { storageOk: boolean; reportStorage: ReportStorage } {
  const [storageOk, setStorageOk] = useState(true);
  const storageFlags = useRef({ ...initialStorageFlags });
  const reportStorage = useCallback<ReportStorage>((key, ok) => {
    storageFlags.current[key] = ok;
    const allOk = Object.values(storageFlags.current).every(Boolean);
    setStorageOk(allOk);
  }, []);
  return { storageOk, reportStorage };
}
