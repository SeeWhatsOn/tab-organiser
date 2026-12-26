import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createActivityLog } from './log/activity-log';
import { createAutopilotState } from './autopilot-state';
import { createIntro } from './start/intro';
import { createSleepSettings } from './sleep/sleep-settings';
import { createStepSettings } from './settings/step-settings';
import type { AutopilotStores } from './start/turn-on';

/** The key in `chrome.storage.local` for the on, off and pause state, for noticing changes. */
export const AUTOPILOT_KEY = 'autopilot';
const LOG_KEY = 'autopilotLog';
const SLEEP_KEY = 'sleepSettings';
/** The key for which steps Autopilot does, for noticing changes. */
export const STEPS_KEY = 'autopilotSteps';
const INTRO_KEY = 'autopilotIntro';

/** Whether Autopilot is on or paused, kept in `chrome.storage.local`. */
export const autopilotState = createAutopilotState(chromeSharedValue('local', AUTOPILOT_KEY));

/** The activity log, kept in `chrome.storage.local`. It never leaves this computer. */
export const activityLog = createActivityLog(chromeSharedValue('local', LOG_KEY));

/** When tabs count as idle, and if Autopilot sleeps them, kept in `chrome.storage.local`. */
export const sleepSettings = createSleepSettings(chromeSharedValue('local', SLEEP_KEY));

/** Which steps Autopilot does, kept in `chrome.storage.local`. */
export const stepSettings = createStepSettings(chromeSharedValue('local', STEPS_KEY));

/** The offer, the first run and the notice, kept in `chrome.storage.local`. */
export const autopilotIntro = createIntro(chromeSharedValue('local', INTRO_KEY));

/** Everything that turning Autopilot on changes. */
export const autopilotStores: AutopilotStores = {
  state: autopilotState,
  steps: stepSettings,
  sleep: sleepSettings,
  intro: autopilotIntro,
};

/** Calls back when anything about Autopilot changes, from any page. */
export function onAutopilotChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>) {
    const keys = [AUTOPILOT_KEY, LOG_KEY, SLEEP_KEY, STEPS_KEY, INTRO_KEY];
    if (keys.some((key) => key in changes)) callback();
  }
  browser.storage.local.onChanged.addListener(listener);
  return () => browser.storage.local.onChanged.removeListener(listener);
}
