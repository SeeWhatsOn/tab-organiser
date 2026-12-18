import { describe, expect, it } from 'vitest';
import type { SharedValue } from '../saved-values/saved-value';
import { createAutopilotState, firstRunAt, isActive, nextAlarmAt } from './autopilot-state';

const NOW = Date.UTC(2026, 9, 6, 12);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function setUp(stored?: unknown) {
  let value = stored;
  const store: SharedValue = {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  };
  return createAutopilotState(store);
}

/** Saved state for an Autopilot that is on and next runs at `nextRunAt`. */
const on = (nextRunAt: number, change = {}) => ({
  isOn: true,
  everyMinutes: 60,
  nextRunAt,
  ...change,
});

describe('Autopilot state', () => {
  it('is off until it is turned on', async () => {
    const autopilot = setUp();
    expect(await autopilot.load()).toEqual({ isOn: false, everyMinutes: 60 });
    expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
  });

  it.each([['on'], [null], [{ isOn: 'true' }], [{ isOn: 1, nextRunAt: NOW }], [[true]]])(
    'is off when the saved state is damaged: %j',
    async (stored) => {
      const autopilot = setUp(stored);
      expect(isActive(await autopilot.load(), NOW)).toBe(false);
      expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
    },
  );

  it('fails, and so runs nothing, when the saved state cannot be read', async () => {
    const autopilot = createAutopilotState({
      get: async () => {
        throw new Error('storage is broken');
      },
      set: async () => undefined,
      inTurn: (change) => change(),
    });
    await expect(autopilot.advance(NOW)).rejects.toThrow('storage is broken');
  });

  it('waits 30 minutes before the first run', async () => {
    const autopilot = setUp();
    await autopilot.turnOn(NOW);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + 30 * MINUTE);
    expect((await autopilot.advance(NOW + 29 * MINUTE)).isRunDue).toBe(false);
    expect((await autopilot.advance(NOW + 30 * MINUTE)).isRunDue).toBe(true);
  });

  it.each([[15], [30], [60], [1440]])(
    'knows before it is turned on when the first run will be, at %i minutes',
    async (everyMinutes) => {
      const autopilot = setUp({ isOn: false, everyMinutes });
      const expected = firstRunAt(everyMinutes, NOW);
      await autopilot.turnOn(NOW);
      expect(expected).toBe(NOW + Math.min(everyMinutes, 30) * MINUTE);
      expect((await autopilot.load()).nextRunAt).toBe(expected);
    },
  );

  it('runs once each time it is due', async () => {
    const autopilot = setUp(on(NOW));
    expect((await autopilot.advance(NOW)).isRunDue).toBe(true);
    expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + HOUR);
  });

  it('has already set the next run when a run starts, so a crash cannot repeat it', async () => {
    const autopilot = setUp(on(NOW));
    const { state } = await autopilot.advance(NOW);
    expect(state.nextRunAt).toBe(NOW + HOUR);
    expect(await autopilot.load()).toEqual(state);
  });

  it('starts the wait again instead of catching up after the computer was asleep', async () => {
    const autopilot = setUp(on(NOW - 9 * HOUR));
    expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + 30 * MINUTE);
  });

  it('waits after the browser starts, even if a run was just due', async () => {
    const autopilot = setUp(on(NOW - MINUTE));
    expect((await autopilot.advance(NOW, { hasJustStarted: true })).isRunDue).toBe(false);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + 30 * MINUTE);
  });

  it('does not bring a later run forward when the browser starts', async () => {
    const autopilot = setUp(on(NOW + 50 * MINUTE));
    await autopilot.advance(NOW, { hasJustStarted: true });
    expect((await autopilot.load()).nextRunAt).toBe(NOW + 50 * MINUTE);
  });

  it.each([[undefined], ['soon'], [NOW + 400 * DAY]])(
    'starts the wait again when the next run is %j',
    async (nextRunAt) => {
      const autopilot = setUp({ ...on(NOW), nextRunAt });
      expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
      const next = (await autopilot.load()).nextRunAt;
      expect(next).toBe(NOW + 30 * MINUTE);
    },
  );

  it('uses a new interval from now on', async () => {
    const autopilot = setUp(on(NOW + HOUR));
    await autopilot.setEveryMinutes(15, NOW);
    expect(await autopilot.load()).toEqual(on(NOW + 15 * MINUTE, { everyMinutes: 15 }));
  });

  it.each([0, -5, 1.5, 4, 1441, Number.NaN, '60'])(
    'goes back to an hour when the saved interval is %j',
    async (everyMinutes) => {
      expect((await setUp(on(NOW, { everyMinutes })).load()).everyMinutes).toBe(60);
    },
  );

  it('stops when turned off, and forgets a pause', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.pause('until-resumed', NOW);
    await autopilot.turnOff();
    expect(await autopilot.load()).toEqual({ isOn: false, everyMinutes: 60 });
  });

  it('puts the next run a whole interval away after an undo', async () => {
    const autopilot = setUp(on(NOW + MINUTE));
    await autopilot.postpone(NOW);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + HOUR);
  });
});

describe('pausing', () => {
  it('runs nothing while paused', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.pause('hour', NOW);
    expect(isActive(await autopilot.load(), NOW + 59 * MINUTE)).toBe(false);
    expect((await autopilot.advance(NOW + 59 * MINUTE)).isRunDue).toBe(false);
  });

  it('turns back on by itself, and waits before the next run', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.pause('hour', NOW);
    expect((await autopilot.advance(NOW + HOUR)).isRunDue).toBe(false);
    expect(await autopilot.load()).toEqual(on(NOW + HOUR + 30 * MINUTE));
  });

  it('runs nothing at once when the pause ended while the computer was asleep', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.pause('hour', NOW);
    expect((await autopilot.advance(NOW + 3 * DAY)).isRunDue).toBe(false);
    expect((await autopilot.load()).nextRunAt).toBe(NOW + 3 * DAY + 30 * MINUTE);
  });

  it('stays paused until it is turned back on, through a restart', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.pause('until-resumed', NOW);
    const later = NOW + 400 * DAY;
    expect((await autopilot.advance(later, { hasJustStarted: true })).isRunDue).toBe(false);
    expect(isActive(await autopilot.load(), later)).toBe(false);
    await autopilot.resume(later);
    expect(await autopilot.load()).toEqual(on(later + 30 * MINUTE));
  });

  it('stays paused when the end of the pause is damaged', async () => {
    const autopilot = setUp(on(NOW, { pausedUntil: 'tomorow' }));
    expect((await autopilot.advance(NOW)).isRunDue).toBe(false);
    expect((await autopilot.load()).pausedUntil).toBe('until-resumed');
  });

  it('does nothing when Autopilot is off', async () => {
    const autopilot = setUp();
    await autopilot.pause('hour', NOW);
    await autopilot.togglePause(NOW);
    await autopilot.resume(NOW);
    expect(await autopilot.load()).toEqual({ isOn: false, everyMinutes: 60 });
  });

  it('switches between paused and running with one shortcut', async () => {
    const autopilot = setUp(on(NOW));
    await autopilot.togglePause(NOW);
    expect((await autopilot.load()).pausedUntil).toBe('until-resumed');
    await autopilot.togglePause(NOW);
    expect(isActive(await autopilot.load(), NOW)).toBe(true);
  });
});

describe('nextAlarmAt', () => {
  it.each([
    ['off', { isOn: false, everyMinutes: 60, nextRunAt: NOW }, undefined],
    ['on', on(NOW), NOW],
    ['paused for a time', on(NOW, { pausedUntil: NOW + HOUR }), NOW + HOUR],
    ['paused until turned back on', on(NOW, { pausedUntil: 'until-resumed' as const }), undefined],
  ])('wakes up for the next thing to do when %s', (_name, state, time) => {
    expect(nextAlarmAt(state)).toBe(time);
  });
});
