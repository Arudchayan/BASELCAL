import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { loadJson, saveJson, STORAGE_KEYS } from './planStorage';
import type { ReportStorage } from './usePlannerStorage';

type Theme = 'dark' | 'light';
export interface ThemeState {
  theme: Theme;
  setTheme: Dispatch<SetStateAction<Theme>>;
}

export function useTheme(reportStorage: ReportStorage): ThemeState {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    loadJson<'dark' | 'light'>(STORAGE_KEYS.theme, 'light'),
  );
  useEffect(() => {
    document.body.classList.toggle('dark', theme === 'dark');
    document.body.classList.toggle('light', theme === 'light');
    reportStorage('theme', saveJson(STORAGE_KEYS.theme, theme));
  }, [theme, reportStorage]);
  return { theme, setTheme };
}
