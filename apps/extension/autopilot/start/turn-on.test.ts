import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../../saved-values/fake-saved-value';
import { createAutopilotState } from '../autopilot-state';
import { createIntro } from './intro';
import { createSleepSettings } from '../sleep/sleep-settings';
import { createStepSettings } from '../settings/step-settings';
import { acceptOffer, changeSteps, readStepsToShow, turnOnAutopilot } from './turn-on';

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

describe('changing steps in Settings', () => {
  it('never turns parking on for someone who had Autopilot off', async () => {
    const stores = setUp();
    expect((await readStepsToShow(stores)).steps).toMatchObject({ group: true, park: false });
    await changeSteps(stores, { steps: { group: false } });
    await turnOnAutopilot(stores, NOW);
    expect(await stores.steps.load()).toMatchObject({ group: false, save: true, park: false });
  });

  it('keeps sleeping off when it was turned off before turning Autopilot on', async () => {
    const stores = setUp();
    expect((await readStepsToShow(stores)).sleep.inAutopilot).toBe(true);
    await changeSteps(stores, { sleep: { inAutopilot: false } });
    await turnOnAutopilot(stores, NOW);
    expect((await stores.sleep.load()).inAutopilot).toBe(false);
  });

  it.each([
    { steps: { group: true } },
    { steps: { save: true } },
    { sleep: { inAutopilot: true } },
  ])(
    'starts with a run that only groups, for someone already using Autopilot: %j',
    async (change) => {
      const stores = setUp({ isOn: true });
      expect((await readStepsToShow(stores)).steps).toMatchObject({ group: false, park: true });
      await changeSteps(stores, change);
      expect(await stores.intro.load()).toMatchObject({ firstRun: 'pending', notice: 'pending' });
      expect((await stores.steps.load()).park).toBe(true);
    },
  );

  it('leaves the first run alone when a step is turned off or only a time changes', async () => {
    const stores = setUp({ isOn: true });
    await changeSteps(stores, { steps: { park: false, saveAfterMinutes: 40 } });
    await changeSteps(stores, { sleep: { idleMinutes: 30 } });
    expect((await stores.intro.load()).firstRun).toBeUndefined();
  });

  it('does not show a notice again that the user has dismissed', async () => {
    const stores = setUp({ isOn: true });
    await changeSteps(stores, { steps: { group: true } });
    await stores.intro.dismissNotice();
    await changeSteps(stores, { steps: { save: true } });
    expect((await stores.intro.load()).notice).toBe('seen');
  });
});
