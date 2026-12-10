import { expect, it } from 'vitest';
import { statusFor } from './ruleEngine';

it('distinguishes minimum credits from an exact credit requirement', () => {
  expect(statusFor(0, 0, 'exact')).toBe('met');
  expect(statusFor(0, 5, 'exact')).toBe('empty');
  expect(statusFor(4, 5, 'exact')).toBe('short');
  expect(statusFor(5, 5, 'exact')).toBe('met');
  expect(statusFor(6, 5, 'exact')).toBe('overshoot');
  expect(statusFor(6, 5, 'min')).toBe('met');
});
