import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { COURSES } from './courses';
import { isOwnerSession } from './studentConfig';
import type { ProgrammeId } from './degrees/types';
import {
  notesStorageKey,
  shortlistStorageKey,
  loadJson,
  isNotesRecord,
  isStringArray,
  saveJson,
} from './planStorage';
import type { Course } from './types';
import type { Dispatch,SetStateAction } from 'react';
import type { ReportStorage } from './usePlannerStorage';

export interface PersonalNotesAndShortlist {
  personalNotes: Record<string, string>;
  setPersonalNotes: Dispatch<SetStateAction<Record<string, string>>>;
  shortlist: string[];
  setShortlist: Dispatch<SetStateAction<string[]>>;
  toggleShortlist(id: string): void;
  updateNote(id: string, text: string): boolean | undefined;
}

export function usePersonalNotesAndShortlist(programmeId: ProgrammeId, reportStorage: ReportStorage): PersonalNotesAndShortlist {
  const [personalNotes, setPersonalNotes] = useState<Record<string, string>>(() =>
    loadJson(notesStorageKey(programmeId), {}, isNotesRecord),
  );
  const [shortlist, setShortlist] = useState<string[]>(() =>
    loadJson(shortlistStorageKey(programmeId), [], isStringArray),
  );
  const currentProgramme = useRef(programmeId);
  const noteSaveOk = useRef(true);
  const owner = isOwnerSession();
  // Card edits are already debounced. Persist the accepted snapshot on commit,
  // before paint/reload, with no second timer that can outlive owner cleanup.
  useLayoutEffect(() => {
    currentProgramme.current = programmeId;
    noteSaveOk.current = saveJson(notesStorageKey(programmeId), personalNotes);
    reportStorage('notes', noteSaveOk.current);
  }, [personalNotes, programmeId, reportStorage]);

  useEffect(() => {
    reportStorage('shortlist', saveJson(shortlistStorageKey(programmeId), shortlist));
  }, [shortlist, programmeId, reportStorage]);
  const toggleShortlist = (id: string) => {
    setShortlist((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const selected = (COURSES as Course[]).find((course) => course.id === id);
      if (!selected?.projectVariantGroup) return [...prev, id];
      return [
        ...prev.filter((existingId) => {
          const existing = (COURSES as Course[]).find((course) => course.id === existingId);
          return existing?.projectVariantGroup !== selected.projectVariantGroup;
        }),
        id,
      ];
    });
  };

  const updateNote = (id: string, text: string) => {
    if (currentProgramme.current !== programmeId || owner !== isOwnerSession()) return;
    flushSync(() => setPersonalNotes((prev) => ({ ...prev, [id]: text })));
    return noteSaveOk.current;
  };

  return { personalNotes, setPersonalNotes, shortlist, setShortlist, toggleShortlist, updateNote };
}
