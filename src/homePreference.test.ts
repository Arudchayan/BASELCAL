import { describe, expect, it } from 'vitest';
import { excludeHome, parseHomePreference, restoreHome, serializeHomePreference } from './homePreference';

describe('Home route preference', () => {
  const syntheticPin = { lat: 47.55, lng: 7.57 };
  it('keeps missing, null and corrupt legacy values inherited', () => {
    for (const raw of [null, 'null', '{', '{}', '{"lat":"47","lng":7}', '{"lat":null,"lng":7}']) {
      expect(parseHomePreference(raw)).toEqual({ kind: 'inherit' });
    }
  });
  it('preserves legacy custom pins and legacy serialized shape', () => {
    const raw = JSON.stringify(syntheticPin);
    const preference = parseHomePreference(raw);
    expect(preference).toEqual({ kind: 'pin', pin: syntheticPin });
    expect(serializeHomePreference(preference)).toBe(raw);
  });
  it('persists explicit exclusion and restores an inherited configured Home by removing the override', () => {
    const excluded = excludeHome({ kind: 'inherit' });
    expect(serializeHomePreference(excluded)).toBe('{"excluded":true,"restore":null}');
    expect(parseHomePreference(serializeHomePreference(excluded))).toEqual(excluded);
    expect(restoreHome(excluded)).toEqual({ kind: 'inherit' });
    expect(serializeHomePreference(restoreHome(excluded))).toBeNull();
  });
  it('retains the exact custom pin while excluded and restores it on explicit action', () => {
    const original = parseHomePreference(JSON.stringify(syntheticPin));
    const excluded = excludeHome(original);
    expect(parseHomePreference(serializeHomePreference(excluded))).toEqual(excluded);
    expect(restoreHome(excluded)).toEqual(original);
    expect(excludeHome(excluded)).toBe(excluded);
    expect(restoreHome(original)).toBe(original);
  });
  it('never accidentally includes Home when the explicit excluded restore pin is malformed', () => {
    expect(parseHomePreference('{"excluded":true,"restore":{"lat":"x","lng":7}}')).toEqual({ kind: 'excluded', restore: null });
    expect(parseHomePreference('{"excluded":true}')).toEqual({ kind: 'excluded', restore: null });
  });
});
