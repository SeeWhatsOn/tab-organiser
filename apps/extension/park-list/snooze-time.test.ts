import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseChosenTime, snoozeEnd } from './snooze-time';

const at = (time: string) => Date.parse(time);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('snoozeEnd', () => {
  it('ends two real hours from now, even when the clocks change in between', () => {
    vi.stubEnv('TZ', 'Europe/London');
    expect(snoozeEnd('two-hours', at('2026-03-29T00:30:00Z'))).toBe(at('2026-03-29T02:30:00Z'));
  });

  it.each([
    ['tomorrow', 'in the evening', '2026-07-06T23:59:00+01:00', '2026-07-07T08:00:00+01:00'],
    ['tomorrow', 'as clocks go forward', '2026-03-28T20:00:00Z', '2026-03-29T08:00:00+01:00'],
    ['next-week', 'on a Wednesday', '2026-07-08T12:00:00+01:00', '2026-07-13T08:00:00+01:00'],
    ['next-week', 'on a Sunday', '2026-07-12T12:00:00+01:00', '2026-07-13T08:00:00+01:00'],
    ['next-week', 'early on a Monday', '2026-07-13T07:00:00+01:00', '2026-07-20T08:00:00+01:00'],
    ['next-week', 'as clocks go back', '2026-10-23T12:00:00+01:00', '2026-10-26T08:00:00Z'],
    ['next-week', 'over New Year', '2026-12-30T12:00:00Z', '2027-01-04T08:00:00Z'],
  ] as const)('ends %s at 8:00 local time, when snoozed %s', (choice, _when, now, end) => {
    vi.stubEnv('TZ', 'Europe/London');
    expect(snoozeEnd(choice, at(now))).toBe(at(end));
  });
});

describe('parseChosenTime', () => {
  const now = at('2026-07-06T12:00:00+01:00');

  it('reads the date and time as local time', () => {
    vi.stubEnv('TZ', 'Europe/London');
    expect(parseChosenTime('2026-07-06T14:30', now)).toBe(at('2026-07-06T14:30:00+01:00'));
  });

  it.each(['', 'soon', '2026-07-06T12:00', '2025-07-06T14:30'])(
    'refuses %j, which is not a time to come',
    (value) => {
      vi.stubEnv('TZ', 'Europe/London');
      expect(parseChosenTime(value, now)).toBeUndefined();
    },
  );
});
