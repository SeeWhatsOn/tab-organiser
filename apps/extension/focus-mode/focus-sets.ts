import { checkTabs } from '@tab-organiser/suggestions';
import type { Session } from '../sessions/session-list';
import { isWebPage, tabsInView, type OpenTab } from '../open-tabs/open-tab';

/** Something the user can focus on, and its open tabs. */
export type FocusChoice = { key: string; name: string; tabIds: number[] };

/** A focus that is on: the session its other tabs were saved in. */
export type FocusSet = { sessionId: string; name: string; startedAt: number; urls: string[] };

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

/** The focuses that are on, the newest first. */
export function listFocusSets(sessions: readonly Session[]): FocusSet[] {
  return sessions
    .flatMap(({ id, name, focus, pages }) =>
      focus
        ? [{ sessionId: id, name, startedAt: focus.startedAt, urls: pages.map(({ url }) => url) }]
        : [],
    )
    .toSorted((a, b) => b.startedAt - a.startedAt);
}

/** Ends a focus. Its session stays saved, with its pages. */
export function endFocusIn(sessions: Session[], id: string): Session[] {
  if (!sessions.some((session) => session.id === id && session.focus)) return sessions;
  return sessions.map((session) => {
    if (session.id !== id) return session;
    const { focus: _, ...rest } = session;
    return rest;
  });
}
