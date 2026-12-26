import { checkTabs } from '@tab-organiser/suggestions';
import { isWebPage, tabsInView, type OpenTab } from '../open-tabs/open-tab';

/** Tabs used this recently are left for a later run, as the user may be about to go back. */
export const JUST_USED_MS = 10 * 60_000;

/** The user's settings that decide which tabs Autopilot may act on. */
export type AutopilotRules = {
  maxTabs: number;
  protectedSites: string[];
  staleAfterMs: number;
  /** Whether to park single tabs that are old or over budget. */
  parksTabs: boolean;
  groupsTabs: boolean;
  /** How long a group goes unused before it is saved and closed. Left out if that is off. */
  saveAfterMs?: number;
  /** Left out unless the user chose to let Autopilot put idle tabs to sleep. */
  sleepAfterMs?: number;
};

/**
 * Picks the stale tabs, and enough of the longest unseen to get back within budget. Picks none if
 * parking is off.
 */
export function pickTabsToPark(tabs: OpenTab[], rules: AutopilotRules, now: number): OpenTab[] {
  const { maxTabs, protectedSites, staleAfterMs } = rules;
  if (!rules.parksTabs) return [];
  const inView = tabsInView(tabs);
  const { staleIds, parkFirstIds } = checkTabs({
    tabs,
    now,
    staleAfterMs,
    budget: { maxTabs },
    protectedSites,
    skipTabIds: tabs.filter((tab) => mustStay(tab, inView, now)).map(({ id }) => id),
  });
  const picked = new Set([...staleIds, ...parkFirstIds]);
  return tabs.filter(({ id }) => picked.has(id));
}

function mustStay(
  { id, incognito, url, lastAccessed }: OpenTab,
  inView: ReadonlySet<number>,
  now: number,
): boolean {
  const isMaybeInUse = lastAccessed === undefined || now - lastAccessed < JUST_USED_MS;
  // Incognito tabs, and pages that aren't on the web, can't be parked.
  return inView.has(id) || isMaybeInUse || incognito || !isWebPage(url);
}
