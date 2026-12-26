import type { SavedAutopilotState } from './autopilot-state';
import type { Intro } from './intro';
import type { SavedSleepSettings } from './sleep-settings';
import type { SavedStepSettings } from './step-settings';

/** The saved values that turning Autopilot on changes. */
export type AutopilotStores = {
  state: Pick<SavedAutopilotState, 'load' | 'turnOn'>;
  steps: SavedStepSettings;
  sleep: SavedSleepSettings;
  intro: Intro;
};

/** Gives Autopilot the steps a new user starts with, unless some have been chosen already. */
export async function chooseDefaultSteps({
  steps,
  sleep,
}: Pick<AutopilotStores, 'steps' | 'sleep'>): Promise<void> {
  if (await steps.isChosen()) return;
  // The steps last, because they mark this as done.
  await sleep.save({ inAutopilot: true });
  await steps.startWithDefaults();
}

/** Turns Autopilot on, for a new user or from Settings. If anything can't be saved, it stays off. */
export async function turnOnAutopilot(stores: AutopilotStores, now: number): Promise<void> {
  await stores.intro.start();
  await chooseDefaultSteps(stores);
  await stores.state.turnOn(now);
}

/**
 * Accepts the offer to people who had the extension before: groups, sleeps and saves. Someone who
 * already had Autopilot on keeps it parking.
 */
export async function acceptOffer(stores: AutopilotStores, now: number): Promise<void> {
  const { isOn } = await stores.state.load();
  // First, so the next run only groups.
  await stores.intro.start();
  if (!isOn) await chooseDefaultSteps(stores);
  await stores.sleep.save({ inAutopilot: true });
  await stores.steps.save({ group: true, save: true, sortInBackground: true });
  if (!isOn) await stores.state.turnOn(now);
}
