import type { TabSnapshot } from '@tab-organiser/suggestions';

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
