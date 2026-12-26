import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../../saved-values/fake-saved-value';
import { createStepSettings } from './step-settings';

const NEW_USER = {
  group: true,
  save: true,
  park: false,
  sortInBackground: true,
  saveAfterMinutes: 2880,
};

function setUp(stored?: unknown) {
  const store = { ...fakeSavedValue(stored), inTurn: <T>(change: () => Promise<T>) => change() };
  return createStepSettings(store);
}

describe('createStepSettings', () => {
  it('only parks for people who used Autopilot before it had steps', async () => {
    const settings = setUp();
    expect(await settings.isChosen()).toBe(false);
    expect(await settings.load()).toMatchObject({
      group: false,
      save: false,
      park: true,
      sortInBackground: false,
    });
  });

  it('groups and saves after two days for new users, and leaves parking off', async () => {
    const settings = setUp();
    await settings.startWithDefaults();
    expect(await settings.isChosen()).toBe(true);
    expect(await settings.load()).toEqual(NEW_USER);
  });

  it('saves each choice without changing the others', async () => {
    const settings = setUp(NEW_USER);
    await settings.save({ park: true });
    await settings.save({ saveAfterMinutes: 40 });
    expect(await settings.load()).toEqual({ ...NEW_USER, park: true, saveAfterMinutes: 40 });
  });

  it.each([10, 40, 1440, 14_400, 525_600])('accepts %i minutes before saving', async (minutes) => {
    const settings = setUp({ ...NEW_USER, saveAfterMinutes: minutes });
    expect((await settings.load()).saveAfterMinutes).toBe(minutes);
  });

  it.each([
    [null],
    ['on'],
    [{}],
    [{ ...NEW_USER, group: 'yes' }],
    [{ ...NEW_USER, saveAfterMinutes: 9 }],
    [{ ...NEW_USER, saveAfterMinutes: 525_601 }],
    [{ ...NEW_USER, saveAfterMinutes: 30.5 }],
    [{ ...NEW_USER, saveAfterMinutes: '2880' }],
  ])('fails when the saved steps are damaged: %j', async (stored) => {
    await expect(setUp(stored).load()).rejects.toThrow('damaged');
  });

  // Two days could be far sooner than the time the user chose.
  it('turns saving off when a damaged time is repaired', async () => {
    const settings = setUp({ ...NEW_USER, saveAfterMinutes: 'ten days' });
    await settings.save({ park: true });
    expect(await settings.load()).toEqual({ ...NEW_USER, park: true, save: false });
  });
});
