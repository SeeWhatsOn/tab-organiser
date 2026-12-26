import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createAutopilotState } from './autopilot-state';
import { createIntro } from './intro';
import { createSleepSettings } from './sleep-settings';
import { createStepSettings } from './step-settings';
import { acceptOffer, turnOnAutopilot } from './turn-on';

const NOW = Date.UTC(2026, 11, 26, 12);
const inMemory = (stored?: unknown) => ({
  ...fakeSavedValue(stored),
  inTurn: <T>(change: () => Promise<T>) => change(),
});

function setUp({ sleep, isOn = false }: { sleep?: unknown; isOn?: boolean } = {}) {
  return {
    state: createAutopilotState(inMemory(isOn ? { isOn, everyMinutes: 60 } : undefined)),
    steps: createStepSettings(inMemory()),
    sleep: createSleepSettings(inMemory(sleep)),
    intro: createIntro(inMemory()),
  };
}

describe('turnOnAutopilot', () => {
  it('turns on grouping, sleeping and saving for a new user, but not parking', async () => {
    const stores = setUp();
    await turnOnAutopilot(stores, NOW);
    expect((await stores.state.load()).isOn).toBe(true);
    expect(await stores.steps.load()).toMatchObject({ group: true, save: true, park: false });
    expect(await stores.sleep.load()).toEqual({ idleMinutes: 120, inAutopilot: true });
    expect((await stores.intro.load()).firstRun).toBe('pending');
  });

  it('keeps steps the user has chosen', async () => {
    const stores = setUp({ sleep: { idleMinutes: 30, inAutopilot: false } });
    await stores.steps.save({ group: false, park: true });
    await turnOnAutopilot(stores, NOW);
    expect(await stores.steps.load()).toMatchObject({ group: false, park: true });
    expect((await stores.sleep.load()).inAutopilot).toBe(false);
  });

  it('stays off if the first run cannot be set up', async () => {
    const stores = setUp();
    stores.intro.start = async () => {
      throw new Error('storage is broken');
    };
    await expect(turnOnAutopilot(stores, NOW)).rejects.toThrow('storage is broken');
    expect((await stores.state.load()).isOn).toBe(false);
  });
});

describe('acceptOffer', () => {
  it('adds the new steps and keeps parking for someone who already had Autopilot on', async () => {
    const stores = setUp({ isOn: true, sleep: { idleMinutes: 30, inAutopilot: false } });
    await stores.intro.offerOnce();
    await acceptOffer(stores, NOW);
    expect(await stores.steps.load()).toMatchObject({ group: true, save: true, park: true });
    expect(await stores.sleep.load()).toEqual({ idleMinutes: 30, inAutopilot: true });
    expect(await stores.intro.load()).toMatchObject({ offer: 'answered', firstRun: 'pending' });
  });

  it('turns Autopilot on without parking for someone who had it off', async () => {
    const stores = setUp();
    await stores.intro.offerOnce();
    await acceptOffer(stores, NOW);
    expect((await stores.state.load()).isOn).toBe(true);
    expect(await stores.steps.load()).toMatchObject({ group: true, save: true, park: false });
  });
});
