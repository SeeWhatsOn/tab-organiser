import type { OpenTab } from './open-tab';

/** Reads the open tabs in every window. */
export async function readOpenTabs(): Promise<OpenTab[]> {
  const tabs = await browser.tabs.query({});
  return tabs.flatMap((tab) => {
    if (tab.id === undefined) return [];
    const { id, url = '', title = '', lastAccessed, pinned, audible = false, windowId } = tab;
    const { active, incognito } = tab;
    return { id, url, title, lastAccessed, pinned, audible, windowId, active, incognito };
  });
}
