import type { TabSuggestions } from './suggest-tabs';

/** The suggestions that come from the AI, which are made once and can outlive a tab's id. */
type AiSuggestionLists = Pick<TabSuggestions, 'groups' | 'merges' | 'readLater'>;

/**
 * Points suggestions at a tab's new id. Chrome can give a tab another id when the tab goes to
 * sleep. A suggestion about other tabs stays the same object.
 */
export function replaceTabId<T extends AiSuggestionLists>(
  suggestions: T,
  oldId: number,
  newId: number,
): T {
  const follow = <Tab extends { tabId: number }>(tab: Tab): Tab =>
    tab.tabId === oldId ? { ...tab, tabId: newId } : tab;
  return {
    ...suggestions,
    groups: suggestions.groups.map((group) =>
      group.tabIds.includes(oldId)
        ? { ...group, tabIds: group.tabIds.map((id) => (id === oldId ? newId : id)) }
        : group,
    ),
    merges: suggestions.merges.map((merge) =>
      [merge.keep, ...merge.close].some(({ tabId }) => tabId === oldId)
        ? { ...merge, keep: follow(merge.keep), close: merge.close.map(follow) }
        : merge,
    ),
    readLater: suggestions.readLater.map(follow),
  };
}
