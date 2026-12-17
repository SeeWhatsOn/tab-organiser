import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { describeRecap } from './describe-recap';
import { createWeeklyRecap } from './weekly-recap';

const at = (time: string) => Date.parse(time);
// 5 October 2026 is a Monday.
const MONDAY = at('2026-10-05T09:00:00Z');
const WEDNESDAY = at('2026-10-07T09:00:00Z');
const NEXT_MONDAY = at('2026-10-12T09:00:00Z');
const MONDAY_AFTER = at('2026-10-19T09:00:00Z');

function setUp(stored?: unknown) {
  const value = fakeSavedValue(stored);
  return { value, recap: createWeeklyRecap({ ...value, inTurn: (change) => change() }) };
}

/** Counting started well before the week of 5 October. */
async function setUpRunning() {
  const all = setUp();
  await all.recap.recordPeak(1, at('2026-09-30T09:00:00Z'));
  return all;
}

beforeEach(() => {
  vi.stubEnv('TZ', 'UTC');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('weekly recap', () => {
  it('adds up a week and shows it once the week is over', async () => {
    const { recap } = await setUpRunning();
    await recap.recordParked(5, MONDAY);
    await recap.recordParked(7, WEDNESDAY);
    await recap.recordRestored(2, WEDNESDAY);
    await recap.recordSlept(4, WEDNESDAY);
    await recap.recordPeak(48, MONDAY);
    await recap.recordPeak(31, WEDNESDAY);
    expect(await recap.toShow(at('2026-10-11T23:59:59Z'))).toBeUndefined();
    expect(await recap.toShow(at('2026-10-12T00:00:00Z'))).toEqual({
      week: '2026-10-05',
      parked: 12,
      restored: 2,
      slept: 4,
      peakTabs: 48,
    });
  });

  it('loses no counts when they arrive together', async () => {
    const value = fakeSavedValue();
    let last: Promise<unknown> = Promise.resolve();
    const recap = createWeeklyRecap({
      ...value,
      inTurn: (change) => {
        const result = last.then(change);
        last = result;
        return result;
      },
    });
    await Promise.all([recap.recordParked(1, MONDAY), recap.recordParked(1, MONDAY)]);
    expect(await recap.toShow(NEXT_MONDAY)).toMatchObject({ parked: 2 });
  });

  it('shows nothing for a new install, or a week when only the peak was counted', async () => {
    const { recap } = setUp();
    expect(await recap.toShow(MONDAY)).toBeUndefined();
    await recap.recordPeak(40, MONDAY);
    expect(await recap.toShow(NEXT_MONDAY)).toBeUndefined();
  });

  it('says when counting began, if that was part way through the week', async () => {
    const { recap } = setUp();
    await recap.recordParked(3, WEDNESDAY);
    expect(await recap.toShow(NEXT_MONDAY)).toMatchObject({ parked: 3, from: WEDNESDAY });
    await recap.recordParked(1, NEXT_MONDAY);
    expect(await recap.toShow(MONDAY_AFTER)).not.toHaveProperty('from');
  });

  it('skips weeks that ended more than a week ago, and deletes them', async () => {
    const { recap, value } = await setUpRunning();
    await recap.recordParked(5, MONDAY);
    expect(await recap.toShow(MONDAY_AFTER)).toBeUndefined();
    await recap.recordPeak(10, MONDAY_AFTER);
    expect(JSON.stringify(await value.get())).not.toContain('2026-10-05');
  });

  it('deletes a dismissed week, and keeps counting this one', async () => {
    const { recap, value } = await setUpRunning();
    await recap.recordParked(5, MONDAY);
    await recap.recordParked(6, NEXT_MONDAY);
    await recap.dismiss('2026-10-05');
    expect(await recap.toShow(NEXT_MONDAY)).toBeUndefined();
    expect(JSON.stringify(await value.get())).not.toContain('2026-10-05');
    expect(await recap.toShow(MONDAY_AFTER)).toMatchObject({ parked: 6 });
  });

  it('deletes the counts and stops counting when turned off', async () => {
    const { recap, value } = await setUpRunning();
    expect(await recap.isOn()).toBe(true);
    await recap.recordParked(5, MONDAY);
    await recap.turn(false, MONDAY);
    await recap.recordParked(5, MONDAY);
    expect(await value.get()).toEqual({ isOn: false });
    expect(await recap.isOn()).toBe(false);
    expect(await recap.toShow(NEXT_MONDAY)).toBeUndefined();
  });

  it('starts afresh when turned back on, but not when it was on already', async () => {
    const { recap } = await setUpRunning();
    await recap.recordParked(5, MONDAY);
    await recap.turn(true, WEDNESDAY);
    expect(await recap.toShow(NEXT_MONDAY)).toMatchObject({ parked: 5 });
    await recap.turn(false, MONDAY);
    await recap.turn(true, WEDNESDAY);
    await recap.recordParked(1, WEDNESDAY);
    expect(await recap.toShow(NEXT_MONDAY)).toMatchObject({ parked: 1, from: WEDNESDAY });
  });

  it('saves nothing when nothing changed', async () => {
    const { recap, value } = await setUpRunning();
    await recap.recordPeak(9, MONDAY);
    const before = await value.get();
    await recap.recordPeak(9, WEDNESDAY);
    await recap.recordParked(0, WEDNESDAY);
    expect(await value.get()).toBe(before);
  });

  it.each([['text'], [null], [{ isOn: 'yes' }], [[]]])(
    'stays off when the saved setting is damaged: %j',
    async (stored) => {
      const { recap } = setUp(stored);
      await recap.recordParked(5, MONDAY);
      expect(await recap.isOn()).toBe(false);
    },
  );

  it('reads damaged counts as none', async () => {
    const { recap } = setUp({
      isOn: true,
      countingSince: 'x',
      weeks: { '2026-10-05': { parked: 'many', restored: -2, slept: 3, peakTabs: 1.5 }, x: null },
    });
    expect(await recap.toShow(NEXT_MONDAY)).toEqual({
      week: '2026-10-05',
      parked: 0,
      restored: 0,
      slept: 3,
      peakTabs: 0,
    });
  });

  it.each([
    // Clocks go forward on Sunday 29 March 2026 and back on Sunday 25 October 2026 in London.
    ['Europe/London', '2026-03-29T23:59:00+01:00', '2026-03-30T00:00:00+01:00'],
    ['Europe/London', '2026-10-25T23:59:00Z', '2026-10-26T00:00:00Z'],
    ['Asia/Tokyo', '2026-10-11T23:59:00+09:00', '2026-10-12T00:00:00+09:00'],
    ['America/Los_Angeles', '2027-01-03T23:59:00-08:00', '2027-01-04T00:00:00-08:00'],
  ])('ends the week at midnight on Sunday, local time, in %s', async (zone, sunday, monday) => {
    vi.stubEnv('TZ', zone);
    const { recap } = setUp();
    await recap.recordParked(1, at(sunday));
    expect(await recap.toShow(at(sunday))).toBeUndefined();
    expect(await recap.toShow(at(monday))).toMatchObject({ parked: 1 });
  });
});

describe('describeRecap', () => {
  const week = { week: '2026-10-05', parked: 12, restored: 3, slept: 5, peakTabs: 48 };

  it('lists the counts', () => {
    expect(describeRecap(week)).toBe('Last week: parked 12, restored 3, slept 5, peak tabs 48.');
  });

  it('leaves out what did not happen, but says when nothing parked was restored', () => {
    expect(describeRecap({ ...week, slept: 0, restored: 0 })).toBe(
      'Last week: parked 12, restored 0, peak tabs 48.',
    );
    expect(describeRecap({ ...week, parked: 0, slept: 0, peakTabs: 0 })).toBe(
      'Last week: restored 3.',
    );
    expect(describeRecap({ ...week, parked: 0, restored: 0 })).toBe(
      'Last week: slept 5, peak tabs 48.',
    );
  });

  it('names the day counting began', () => {
    expect(describeRecap({ ...week, from: WEDNESDAY })).toBe(
      'Last week, from Wednesday: parked 12, restored 3, slept 5, peak tabs 48.',
    );
  });
});
