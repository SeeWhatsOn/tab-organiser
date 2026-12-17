import { useEffect, useState } from 'react';
import { suggestTabs, type CloseSuggestion, type TabSnapshot } from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import type { OpenTabsView } from '../tab-budget/use-open-tabs';
import { hoursToMs } from './age-threshold';

/**
 * Suggests which tabs to close, using rules only, so nothing is sent to a model. Empty until both
 * settings are known, so the list doesn't flash suggestions made with the defaults.
 */
export function useCloseSuggestions(
  { tabs, now }: OpenTabsView,
  staleAfterHours: number | undefined,
  protectedSites: string[] | undefined,
  showError: ShowError,
): CloseSuggestion[] {
  const [suggestions, setSuggestions] = useState<CloseSuggestion[]>([]);

  useEffect(() => {
    if (staleAfterHours === undefined || !protectedSites) return;
    let isCurrent = true;
    suggestTabs({
      tabs: tabs.flatMap(toSnapshot),
      now,
      staleAfterMs: hoursToMs(staleAfterHours),
      protectedSites,
    })
      .then(({ close }) => {
        if (isCurrent) setSuggestions(close);
      })
      .catch((e: unknown) => showError(`Could not make suggestions: ${errorMessage(e)}`));
    return () => {
      isCurrent = false;
    };
  }, [tabs, now, staleAfterHours, protectedSites, showError]);

  return suggestions;
}

/** Turns a Chrome tab into what the rules and the AI look at. Empty if it has no id or address. */
export function toSnapshot(tab: Browser.tabs.Tab): TabSnapshot[] {
  if (tab.id === undefined || !tab.url) return [];
  return [
    {
      id: tab.id,
      url: tab.url,
      title: tabTitle(tab),
      lastAccessed: tab.lastAccessed,
      pinned: tab.pinned,
      audible: tab.audible ?? false,
      windowId: tab.windowId,
      incognito: tab.incognito,
      isGrouped: tab.groupId !== browser.tabGroups.TAB_GROUP_ID_NONE,
    },
  ];
}

/** The tab's title, or a stand-in while it has none. */
export function tabTitle(tab: Browser.tabs.Tab): string {
  return tab.title || '(untitled)';
}
