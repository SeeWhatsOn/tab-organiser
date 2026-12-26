import { PROVIDER_KEY, providerChoice } from '../ai-provider/chrome-provider-choice';
import { backgroundConsent, CONSENT_KEY } from '../ai-provider/chrome-background-consent';
import { getProviderStatus } from '../ai-provider/provider-status';
import { findReadyAi } from '../ai-provider/ready-ai';
import { isActive } from '../autopilot/autopilot-state';
import {
  AUTOPILOT_KEY,
  autopilotState,
  STEPS_KEY,
  stepSettings,
} from '../autopilot/chrome-autopilot-store';
import { isFocusing } from '../focus-mode/focus-tabs';
import { errorMessage } from '../messages/error-message';
import { chromeSavedValue, chromeSharedValue } from '../saved-values/chrome-saved-value';
import { nextSortAt, type SortTimes } from './next-sort-time';
import { sortOpenTabs } from './sort-open-tabs';

const ALARM = 'sortTabs';

/** Cleared when Chrome closes, so tabs are sorted soon after it starts. */
const times = chromeSharedValue('session', 'sortTimes');

/** The key in `chrome.storage.local` for why sorting doesn't work, for noticing changes. */
export const SORT_PROBLEM_KEY = 'backgroundSortProblem';
const problem = chromeSavedValue('local', SORT_PROBLEM_KEY);

/** Why tabs aren't being sorted in the background. Undefined if they are. */
export async function readSortProblem(): Promise<string | undefined> {
  const saved = await problem.get();
  return typeof saved === 'string' && saved !== '' ? saved : undefined;
}

/**
 * Sorts new tabs into tasks while the full page is closed, as part of Autopilot. Call as the
 * service worker starts.
 */
export function watchTabsToSort(): void {
  // An alarm and not a timer, because Chrome stops an idle service worker after 30 seconds.
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === ALARM) sort().catch(report);
  });
  browser.tabs.onUpdated.addListener((_id, { url }) => {
    if (url !== undefined) scheduleSoon();
  });
  browser.storage.local.onChanged.addListener((changes) => {
    // Each run changes Autopilot's state too, which also picks up anything that was missed.
    const keys = [AUTOPILOT_KEY, STEPS_KEY, PROVIDER_KEY, CONSENT_KEY];
    if (keys.some((key) => key in changes)) scheduleSoon();
  });
  browser.runtime.onStartup.addListener(scheduleSoon);
}

function scheduleSoon(): void {
  schedule().catch(report);
}

async function schedule(): Promise<void> {
  if (!(await isWanted())) return;
  await times.inTurn(async () => {
    const now = Date.now();
    const saved = readTimes(await times.get());
    await times.set({ ...saved, firstChangeAt: saved.firstChangeAt ?? now });
    await browser.alarms.create(ALARM, { when: nextSortAt(now, saved) });
  });
}

async function sort(): Promise<void> {
  await times.inTurn(() => times.set({ lastSortAt: Date.now() }));
  if (!(await isWanted()) || (await isFocusing())) return;
  await problem.set((await trySort()) ?? '');
}

/** Resolves to why it didn't work, if it didn't. */
async function trySort(): Promise<string | undefined> {
  try {
    const { ai } = await sortOpenTabs({ inBackground: true });
    const chosen = await providerChoice.load();
    const { toUse = chosen } = await findReadyAi(chosen, getProviderStatus);
    // First, because the decision model can work while the AI that names new tasks may not be used.
    if (!(await backgroundConsent.isGiven(toUse))) {
      return 'Your AI isn’t on this computer. Allow sorting in the background in Settings.';
    }
    if (ai.state === 'failed') return ai.message;
    return ai.state === 'off'
      ? 'The AI isn’t ready. Open the Tab Overdrive page to set it up.'
      : undefined;
  } catch (e: unknown) {
    return errorMessage(e);
  }
}

async function isWanted(): Promise<boolean> {
  return (
    isActive(await autopilotState.load(), Date.now()) &&
    (await stepSettings.load()).sortInBackground
  );
}

function readTimes(saved: unknown): SortTimes {
  const { firstChangeAt, lastSortAt }: Record<string, unknown> =
    typeof saved === 'object' && saved !== null ? { ...saved } : {};
  return {
    ...(typeof firstChangeAt === 'number' && { firstChangeAt }),
    ...(typeof lastSortAt === 'number' && { lastSortAt }),
  };
}

function report(e: unknown): void {
  console.error(`Sorting tabs: ${errorMessage(e)}`);
}
