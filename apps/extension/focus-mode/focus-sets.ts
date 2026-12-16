import { checkTabs } from '@tab-organiser/suggestions';
import type { ParkedFocus, ParkedTab } from '../park-list/park-list';
import { isWebPage, tabsInView, type OpenTab } from '../tab-budget/open-tab';

/** Something the user can focus on, and its open tabs. */
export type FocusChoice = { key: string; name: string; tabIds: number[] };

/** The tabs set aside for one focus. The focus is on for as long as any are left. */
export type FocusSet = ParkedFocus & { urls: string[] };

/**
 * What the user can focus on: their Chrome tab groups. Groups with the same name count as one.
 * Topics (#30) can be added here.
 */
export function listFocusChoices(
  tabs: readonly { id?: number; groupId: number }[],
  groups: readonly { id: number; title?: string }[],
): FocusChoice[] {
  const choices = new Map<string, FocusChoice>();
  for (const { id, title } of groups) {
    const tabIds = tabs.filter(({ groupId }) => groupId === id).flatMap((tab) => tab.id ?? []);
    if (tabIds.length === 0) continue;
    const name = title?.trim();
    const key = name ? `name ${name}` : `group ${id}`;
    const earlierIds = choices.get(key)?.tabIds ?? [];
    choices.set(key, { key, name: name || 'Unnamed group', tabIds: [...earlierIds, ...tabIds] });
  }
  return [...choices.values()];
}

/**
 * The tabs to park when a focus starts: those outside it, in every window. Leaves the tabs in view,
 * so no window closes, protected tabs, and tabs that can't be parked.
 */
export function pickTabsToSetAside(
  tabs: OpenTab[],
  keepIds: readonly number[],
  protectedSites: string[],
): OpenTab[] {
  const { protectedIds } = checkTabs({ tabs, now: 0, protectedSites });
  const staying = new Set([...keepIds, ...protectedIds, ...tabsInView(tabs)]);
  return tabs.filter(({ id, incognito, url }) => !staying.has(id) && !incognito && isWebPage(url));
}

/** The tabs set aside for each focus, the newest focus first. */
export function listFocusSets(parkedTabs: readonly ParkedTab[]): FocusSet[] {
  const sets = new Map<number, FocusSet>();
  for (const { url, focus } of parkedTabs) {
    if (!focus) continue;
    const set = sets.get(focus.startedAt) ?? { ...focus, urls: [] };
    sets.set(focus.startedAt, { ...set, urls: [...set.urls, url] });
  }
  return [...sets.values()].toSorted((a, b) => b.startedAt - a.startedAt);
}

/** Ends a focus but leaves its tabs parked, as one topic. Their time to expire starts now. */
export function releaseFocusSet(tabs: ParkedTab[], startedAt: number, now: number): ParkedTab[] {
  return tabs.map((tab) => {
    const { focus, ...rest } = tab;
    if (focus?.startedAt !== startedAt) return tab;
    return { ...rest, parkedAt: now, topic: `Set aside for ${focus.name}` };
  });
}
