import { createBudgetSettings } from '../tab-budget/budget-settings';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import type { OpenTab } from '../tab-budget/open-tab';
import { readOpenTabs } from '../tab-budget/read-open-tabs';
import { countSleptTabs } from '../weekly-recap/chrome-weekly-recap';
import { sleepSettings } from './chrome-autopilot-store';
import { pickTabsToSleep, type SleepRules } from './pick-tabs-to-sleep';
import { minutesToMs } from './sleep-settings';
import { sleepTabs, type SleepingApi, type SleepResult } from './sleep-tabs';

const budgetSettings = createBudgetSettings(chromeBudgetSettingsStore);

/** The tabs that can be put to sleep now. Fails if a setting that decides this can't be read. */
export async function findIdleTabs(now: number): Promise<OpenTab[]> {
  return pickTabsToSleep(await readOpenTabs(), await loadSleepRules(), now);
}

/**
 * Puts tabs to sleep: they stay in the tab bar, and load again when clicked. Works in the popup and
 * the service worker. Don't use the ids afterwards, as Chrome can give a sleeping tab a new one.
 * `loadRules` is asked again before each tab, and defaults to the user's saved settings.
 */
export async function sleepOpenTabs(
  tabIds: readonly number[],
  now: number,
  loadRules: SleepingApi['loadRules'] = loadSleepRules,
): Promise<SleepResult> {
  const counting: Promise<void>[] = [];
  async function discard(id: number): Promise<boolean> {
    const isAsleep = (await browser.tabs.discard(id))?.discarded === true;
    // Counted one by one, in case the popup is closed half way. Not waited for until the end.
    if (isAsleep) counting.push(countSleptTabs(1));
    return isAsleep;
  }
  const result = await sleepTabs(tabIds, { loadRules, readTabs: readOpenTabs, discard }, now);
  await Promise.all(counting);
  return result;
}

/** The addresses of the tabs that are asleep, put there by us or by Chrome. */
export async function readSleepingUrls(): Promise<string[]> {
  return (await readOpenTabs()).filter(({ discarded }) => discarded).map(({ url }) => url);
}

async function loadSleepRules(): Promise<SleepRules> {
  const { protectedSites } = await budgetSettings.load();
  const { idleMinutes } = await sleepSettings.load();
  return { protectedSites, sleepAfterMs: minutesToMs(idleMinutes) };
}
