import { describe, expect, it } from 'vitest';
import { loadRules } from './load-rules';
import type { SleepSettings } from '../sleep/sleep-settings';
import type { StepSettings } from './step-settings';

const HOUR = 60 * 60_000;
const SAVED = { maxTabs: 100, protectedSites: ['mail.test'], nudges: true };

const fakeStore = (value: unknown) => ({ get: async () => value, set: async () => undefined });
const STEPS: StepSettings = {
  group: false,
  save: false,
  park: true,
  sortInBackground: false,
  saveAfterMinutes: 2880,
};
const noSteps = async () => STEPS;
const load = (
  budget: unknown,
  staleAfterHours: unknown,
  sleep: SleepSettings = { idleMinutes: 120, inAutopilot: false },
  steps: Partial<StepSettings> = {},
) =>
  loadRules(
    fakeStore(budget),
    fakeStore(staleAfterHours),
    async () => sleep,
    async () => ({ ...STEPS, ...steps }),
  );

const noSleeping = async () => ({ idleMinutes: 120, inAutopilot: false });

describe('loadRules', () => {
  it('uses the saved budget, protected sites and tab age', async () => {
    expect(await load(SAVED, 72)).toEqual({
      maxTabs: 100,
      protectedSites: ['mail.test'],
      staleAfterMs: 72 * HOUR,
      parksTabs: true,
      groupsTabs: false,
    });
  });

  it('includes sleeping only if the user chose it', async () => {
    const sleeps = await load(SAVED, 72, { idleMinutes: 60, inAutopilot: true });
    expect(sleeps.sleepAfterMs).toBe(HOUR);
    const parksOnly = await load(SAVED, 72, { idleMinutes: 60, inAutopilot: false });
    expect(parksOnly).not.toHaveProperty('sleepAfterMs');
  });

  it('includes each step only if it is on', async () => {
    const all = await load(SAVED, 72, undefined, { group: true, save: true, saveAfterMinutes: 40 });
    expect(all).toMatchObject({ groupsTabs: true, saveAfterMs: (40 / 60) * HOUR });
    const none = await load(SAVED, 72, undefined, { park: false });
    expect(none).toMatchObject({ parksTabs: false, groupsTabs: false });
    expect(none).not.toHaveProperty('saveAfterMs');
  });

  it('uses the defaults when nothing has been saved', async () => {
    expect(await load(undefined, undefined)).toEqual({
      maxTabs: 30,
      protectedSites: [],
      staleAfterMs: 168 * HOUR,
      parksTabs: true,
      groupsTabs: false,
    });
  });

  // Falling back to a default could park tabs the user chose to keep.
  it.each([
    ['protected sites', { ...SAVED, protectedSites: 'mail.test' }, 72],
    ['one protected site', { ...SAVED, protectedSites: ['mail.test', 7] }, 72],
    ['budget', { ...SAVED, maxTabs: '100' }, 72],
    ['budget settings', 'broken', 72],
    ['tab age', SAVED, '72'],
    ['tab age', SAVED, null],
  ])('fails when the saved %s cannot be read', async (_name, budget, age) => {
    await expect(load(budget, age)).rejects.toThrow('damaged');
  });

  it('fails when storage fails', async () => {
    const broken = {
      get: async () => {
        throw new Error('storage is broken');
      },
      set: async () => undefined,
    };
    await expect(loadRules(broken, fakeStore(72), noSleeping, noSteps)).rejects.toThrow(
      'storage is broken',
    );
    await expect(loadRules(fakeStore(SAVED), broken, noSleeping, noSteps)).rejects.toThrow(
      'storage is broken',
    );
    await expect(loadRules(fakeStore(SAVED), fakeStore(72), broken.get, noSteps)).rejects.toThrow(
      'storage is broken',
    );
    await expect(
      loadRules(fakeStore(SAVED), fakeStore(72), noSleeping, broken.get),
    ).rejects.toThrow('storage is broken');
  });
});
