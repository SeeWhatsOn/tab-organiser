import type { SavedAutopilotState } from '../autopilot-state';
import type { Intro } from './intro';
import type { SavedSleepSettings, SleepSettings } from '../sleep/sleep-settings';
import { NEW_USER, type SavedStepSettings, type StepSettings } from '../settings/step-settings';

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

/** The steps as Settings shows them. With Autopilot off and none chosen, those it would start with. */
export async function readStepsToShow(
  stores: AutopilotStores,
): Promise<{ steps: StepSettings; sleep: SleepSettings }> {
  const [steps, sleep] = await Promise.all([
    stores.steps.loadForEditing(),
    stores.sleep.loadForEditing(),
  ]);
  if (!(await isYetToStart(stores))) return { steps, sleep };
  return { steps: NEW_USER, sleep: { ...sleep, inAutopilot: true } };
}

/** Saves steps chosen in Settings. If one that is new to the user is turned on, the next run only groups. */
export async function changeSteps(
  stores: AutopilotStores,
  { steps, sleep }: { steps?: Partial<StepSettings>; sleep?: Partial<SleepSettings> },
): Promise<void> {
  // So the steps that weren't changed are saved as they were shown, with parking off.
  if (await isYetToStart(stores)) await chooseDefaultSteps(stores);
  const turnsOn = steps?.group || steps?.save || sleep?.inAutopilot;
  if (turnsOn && (await stores.state.load()).isOn) await stores.intro.start();
  if (steps) await stores.steps.save(steps);
  if (sleep) await stores.sleep.save(sleep);
}

/** Someone with Autopilot off has not agreed to parking, unlike those who used it before steps. */
async function isYetToStart({ state, steps }: AutopilotStores): Promise<boolean> {
  return !(await state.load()).isOn && !(await steps.isChosen());
}
