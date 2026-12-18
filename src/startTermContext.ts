import { createContext, useContext } from 'react';
import { DEFAULT_START_TERM, type StartTerm } from './semesterCalendar';

export const StartTermContext = createContext<StartTerm>(DEFAULT_START_TERM);
export const useStartTerm = () => useContext(StartTermContext);
