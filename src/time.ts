/**
 * Single clock-range parser shared by clash detection, timetable layout,
 * ICS export and the catalogue validator (Node loads this file directly).
 *
 * Accepts "H:MM-H:MM" / "HH:MM - HH:MM" with a hyphen, en dash or em dash.
 * Rejects anything else: missing minutes ("8-10"), hours outside 0–23,
 * minutes outside 0–59, and ranges whose end is not after the start.
 */
export type ClockRange = {
  /** Zero-padded "HH:MM". */
  from: string;
  to: string;
  /** Decimal hours, e.g. 8.25 for 08:15. */
  start: number;
  end: number;
};

const CLOCK_RANGE = /^\s*(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*$/;

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function parseClockRange(timeStr: string | null | undefined): ClockRange | null {
  if (typeof timeStr !== 'string') return null;
  const match = timeStr.match(CLOCK_RANGE);
  if (!match) return null;
  const [startH, startM, endH, endM] = match.slice(1).map(Number);
  if (startH > 23 || endH > 23 || startM > 59 || endM > 59) return null;
  const start = startH + startM / 60;
  const end = endH + endM / 60;
  if (end <= start) return null;
  return {
    from: `${pad2(startH)}:${pad2(startM)}`,
    to: `${pad2(endH)}:${pad2(endM)}`,
    start,
    end,
  };
}
