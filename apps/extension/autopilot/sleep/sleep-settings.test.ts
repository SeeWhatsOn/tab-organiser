import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../../saved-values/fake-saved-value';
import { createSleepSettings } from './sleep-settings';

const DEFAULTS = { idleMinutes: 120, inAutopilot: false };

function setUp(stored?: unknown) {
  const store = { ...fakeSavedValue(stored), inTurn: <T>(change: () => Promise<T>) => change() };
  return createSleepSettings(store);
}

describe('createSleepSettings', () => {
  it('starts at two hours, and leaves sleeping out of Autopilot until the user chooses it', async () => {
    expect(await setUp().load()).toEqual(DEFAULTS);
  });

  it('saves each setting without changing the other', async () => {
    const settings = setUp();
    await settings.save({ inAutopilot: true });
    await settings.save({ idleMinutes: 30 });
    expect(await settings.load()).toEqual({ idleMinutes: 30, inAutopilot: true });
  });

  it.each([15, 10080])('accepts %i minutes, the edge of the allowed range', async (idleMinutes) => {
    expect((await setUp({ idleMinutes, inAutopilot: true }).load()).idleMinutes).toBe(idleMinutes);
  });

  it.each([
    [null],
    ['120'],
    [{}],
    [{ inAutopilot: true }],
    [{ idleMinutes: 14, inAutopilot: true }],
    [{ idleMinutes: 10081, inAutopilot: true }],
    [{ idleMinutes: 30.5, inAutopilot: true }],
    [{ idleMinutes: 30, inAutopilot: 'true' }],
  ])(
    'fails when the saved settings are damaged, but offers usable ones to edit: %j',
    async (stored) => {
      const settings = setUp(stored);
      await expect(settings.load()).rejects.toThrow('damaged');
      const toEdit = await settings.loadForEditing();
      expect(toEdit.idleMinutes).toBeGreaterThanOrEqual(15);
      await settings.save({});
      expect(await settings.load()).toEqual(toEdit);
    },
  );

  it('never takes a damaged choice as a yes', async () => {
    const settings = setUp({ idleMinutes: 30, inAutopilot: 1 });
    expect(await settings.loadForEditing()).toEqual({ idleMinutes: 30, inAutopilot: false });
  });
});
