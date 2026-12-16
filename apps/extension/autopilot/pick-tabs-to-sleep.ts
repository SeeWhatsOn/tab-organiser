import { checkTabs } from '@tab-organiser/suggestions';
import { isWebPage, type OpenTab } from '../tab-budget/open-tab';
import { pickTabsToPark, type AutopilotRules } from './pick-tabs-to-park';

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
  const viewsInUse = new Set(
    tabs.flatMap(({ active, splitViewId }) => (active ? (splitViewId ?? []) : [])),
  );
  const { staleIds } = checkTabs({
    tabs,
    now,
    staleAfterMs: sleepAfterMs,
    protectedSites,
    skipTabIds: tabs.filter((tab) => mustStayAwake(tab, viewsInUse)).map(({ id }) => id),
  });
  const picked = new Set(staleIds);
  return tabs.filter(({ id }) => picked.has(id));
}

/**
 * Picks the tabs an Autopilot run puts to sleep, after parking. Leaves out any that parking would
 * pick: one that is still open may be asking "Leave site?", and sleeping would lose its text.
 */
export function pickTabsToSleepInRun(
  tabs: OpenTab[],
  rules: AutopilotRules,
  now: number,
): OpenTab[] {
  const { protectedSites, sleepAfterMs } = rules;
  if (sleepAfterMs === undefined) return [];
  const toPark = new Set(pickTabsToPark(tabs, rules, now).map(({ id }) => id));
  return pickTabsToSleep(tabs, { protectedSites, sleepAfterMs }, now).filter(
    ({ id }) => !toPark.has(id),
  );
}

function mustStayAwake(tab: OpenTab, viewsInUse: ReadonlySet<number>): boolean {
  const { active, splitViewId, discarded, isLoading, autoDiscardable, incognito, url } = tab;
  const isInView = active || (splitViewId !== undefined && viewsInUse.has(splitViewId));
  // Sleeping a tab that is loading would lose the page it is going to.
  return (
    isInView ||
    discarded === true ||
    isLoading === true ||
    autoDiscardable === false ||
    incognito ||
    !isWebPage(url)
  );
}
