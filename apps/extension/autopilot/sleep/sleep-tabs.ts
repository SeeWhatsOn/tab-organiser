import type { OpenTab } from '../../open-tabs/open-tab';
import { pickTabsToSleep, type SleepRules } from './pick-tabs-to-sleep';

/** The Chrome and settings calls that sleeping needs, so tests can pass a fake. */
export type SleepingApi = {
  /** Must fail if a setting can't be read. Undefined means the user no longer wants this. */
  loadRules(): Promise<SleepRules | undefined>;
  readTabs(): Promise<OpenTab[]>;
  /** Resolves to whether the tab is now asleep. */
  discard(id: number): Promise<boolean>;
};

/** What a sleep did. */
export type SleepResult = { slept: { url: string; title: string }[]; leftAwake: number };

/**
 * Puts tabs to sleep, one at a time. Right before each one it reads the settings and the tabs
 * again, because Chrome neither refuses a tab in view nor asks about unsaved text.
 */
export async function sleepTabs(
  tabIds: readonly number[],
  { loadRules, readTabs, discard }: SleepingApi,
  now: number,
): Promise<SleepResult> {
  const slept: SleepResult['slept'] = [];
  for (const id of tabIds) {
    const rules = await loadRules();
    if (!rules) break;
    const tab = pickTabsToSleep(await readTabs(), rules, now).find((each) => each.id === id);
    if (!tab) continue;
    // Chrome refuses some tabs, for example one that has just closed.
    const isAsleep = await discard(id).catch(() => false);
    if (isAsleep) slept.push({ url: tab.url, title: tab.title });
  }
  return { slept, leftAwake: tabIds.length - slept.length };
}
