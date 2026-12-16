import { afterEach, describe, expect, it, vi } from 'vitest';
import { pauseEnd } from './pause-end';

function inTimeZone(zone: string) {
  vi.stubEnv('TZ', zone);
}

const at = (time: string) => Date.parse(time);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('pauseEnd', () => {
  it('ends an hour from now', () => {
    expect(pauseEnd('hour', at('2026-10-06T12:00:00Z'))).toBe(at('2026-10-06T13:00:00Z'));
  });

  it('has no end when the user turns it back on', () => {
    expect(pauseEnd('until-resumed', at('2026-10-06T12:00:00Z'))).toBe('until-resumed');
  });

  it.each([
    ['in the afternoon', 'Europe/London', '2026-07-06T15:00:00+01:00', '2026-07-07T08:00:00+01:00'],
    [
      'just before midnight',
      'Asia/Tokyo',
      '2026-07-06T23:59:00+09:00',
      '2026-07-07T08:00:00+09:00',
    ],
    ['just after midnight', 'Asia/Tokyo', '2026-07-06T00:01:00+09:00', '2026-07-07T08:00:00+09:00'],
    ["on New Year's Eve", 'UTC', '2026-12-31T20:00:00Z', '2027-01-01T08:00:00Z'],
    // Clocks go forward on 29 March 2026 and back on 25 October 2026 in London.
    [
      'the night clocks go forward',
      'Europe/London',
      '2026-03-28T20:00:00Z',
      '2026-03-29T08:00:00+01:00',
    ],
    [
      'the night clocks go back',
      'Europe/London',
      '2026-10-24T20:00:00+01:00',
      '2026-10-25T08:00:00Z',
    ],
  ])('ends at 8:00 local time tomorrow, when paused %s', (_name, zone, now, end) => {
    inTimeZone(zone);
    expect(pauseEnd('tomorrow', at(now))).toBe(at(end));
  });
});
