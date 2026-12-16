import type { OpenTab } from './open-tab';

/** `tabs.SPLIT_VIEW_ID_NONE`, which is missing before Chrome 140. */
const NO_SPLIT_VIEW = -1;

/** Reads the open tabs in every window. */
export async function readOpenTabs(): Promise<OpenTab[]> {
  const tabs = await browser.tabs.query({});
  return tabs.flatMap((tab) => {
    if (tab.id === undefined) return [];
    const { id, url = '', title = '', lastAccessed, pinned, audible = false, windowId } = tab;
    const { active, incognito, discarded, autoDiscardable } = tab;
    const isInSplitView = tab.splitViewId !== undefined && tab.splitViewId !== NO_SPLIT_VIEW;
    return {
      id,
      url,
      title,
      lastAccessed,
      pinned,
      audible,
      windowId,
      active,
      incognito,
      discarded,
      isLoading: tab.status === 'loading',
      autoDiscardable,
      ...(isInSplitView && { splitViewId: tab.splitViewId }),
    };
  });
}
