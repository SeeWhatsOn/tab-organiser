import { checkTabs } from '@tab-organiser/suggestions';
import { isWebPage, tabsInView, type OpenTab } from '../../open-tabs/open-tab';
import { pickTabsToSave } from '../groups/pick-groups';
import { pickTabsToPark, type AutopilotRules } from '../pick-tabs-to-park';

/** The user's settings that decide which tabs may be put to sleep. */
export type SleepRules = {
  protectedSites: string[];
  /** How long a tab goes unused before it counts as idle. */
  sleepAfterMs: number;
};

/**
 * Picks the idle tabs that can be put to sleep. Chrome itself would also sleep tabs that are in
 * view, pinned, playing or marked to be kept awake, so this is the only check that stops that.
 */
export function pickTabsToSleep(
  tabs: OpenTab[],
  { protectedSites, sleepAfterMs }: SleepRules,
  now: number,
): OpenTab[] {
  const inView = tabsInView(tabs);
  const { staleIds } = checkTabs({
    tabs,
    now,
    staleAfterMs: sleepAfterMs,
    protectedSites,
    skipTabIds: tabs.filter((tab) => mustStayAwake(tab, inView)).map(({ id }) => id),
  });
  const picked = new Set(staleIds);
  return tabs.filter(({ id }) => picked.has(id));
}

/**
 * Picks the tabs an Autopilot run puts to sleep, after saving and parking. Leaves out any that
 * those would pick: one that is still open may be asking "Leave site?", and sleeping would lose its
 * text.
 */
export function pickTabsToSleepInRun(
  tabs: OpenTab[],
  rules: AutopilotRules,
  now: number,
): OpenTab[] {
  const { protectedSites, sleepAfterMs } = rules;
  if (sleepAfterMs === undefined) return [];
  const toClose = new Set(
    [...pickTabsToSave(tabs, rules, now), ...pickTabsToPark(tabs, rules, now)].map(({ id }) => id),
  );
  return pickTabsToSleep(tabs, { protectedSites, sleepAfterMs }, now).filter(
    ({ id }) => !toClose.has(id),
  );
}

function mustStayAwake(tab: OpenTab, inView: ReadonlySet<number>): boolean {
  const { id, discarded, isLoading, autoDiscardable, incognito, url } = tab;
  // Sleeping a tab that is loading would lose the page it is going to.
  return (
    inView.has(id) ||
    discarded === true ||
    isLoading === true ||
    autoDiscardable === false ||
    incognito ||
    !isWebPage(url)
  );
}
