export type SavedHome = { lat: number; lng: number };
export type HomePreference =
  | { kind: 'inherit' }
  | { kind: 'pin'; pin: SavedHome }
  | { kind: 'excluded'; restore: SavedHome | null };

function pinOf(value: unknown): SavedHome | null {
  if (typeof value !== 'object' || value === null) return null;
  const { lat, lng } = value as Partial<SavedHome>;
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng } : null;
}

/** Preserve the old {lat,lng} format; absence/corruption still inherits config. */
export function parseHomePreference(raw: string | null): HomePreference {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (typeof value === 'object' && value !== null && 'excluded' in value && value.excluded === true) {
      // An explicit exclusion stays excluded even if its optional restore pin is malformed.
      return { kind: 'excluded', restore: pinOf('restore' in value ? value.restore : null) };
    }
    const pin = pinOf(value);
    if (pin) return { kind: 'pin', pin };
  } catch { /* invalid legacy value */ }
  return { kind: 'inherit' };
}

export function excludeHome(preference: HomePreference): HomePreference {
  return preference.kind === 'excluded' ? preference : { kind: 'excluded', restore: preference.kind === 'pin' ? preference.pin : null };
}

export function restoreHome(preference: HomePreference): HomePreference {
  if (preference.kind !== 'excluded') return preference;
  return preference.restore ? { kind: 'pin', pin: preference.restore } : { kind: 'inherit' };
}

export function serializeHomePreference(preference: HomePreference): string | null {
  if (preference.kind === 'inherit') return null;
  if (preference.kind === 'pin') return JSON.stringify(preference.pin);
  return JSON.stringify({ excluded: true, restore: preference.restore });
}
