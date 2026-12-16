import type { GroupSuggestion } from './group-suggestions';
import type { TabSnapshot } from './tab-snapshot';

/** Whether a tab can join a new group. Chrome would unpin it, or take it out of its own group. */
export function isGroupable(tab: TabSnapshot): boolean {
  return !tab.pinned && !tab.isGrouped;
}

/**
 * Cuts groups down to what can be created without side effects, and drops any left with one tab.
 * Chrome would pull tabs from other windows into the new group, so each window gets its own group.
 * Each tab ends up in one group at most. Run it again on fresh tabs before creating a group.
 */
export function keepGroupable(groups: GroupSuggestion[], tabs: TabSnapshot[]): GroupSuggestion[] {
  const available = new Map(tabs.filter(isGroupable).map((tab) => [tab.id, tab]));
  const kept: GroupSuggestion[] = [];
  for (const { name, reason, tabIds } of groups) {
    const byWindow = new Map<number | undefined, number[]>();
    for (const id of tabIds) {
      const tab = available.get(id);
      if (tab) byWindow.set(tab.windowId, [...(byWindow.get(tab.windowId) ?? []), id]);
    }
    for (const [windowId, ids] of byWindow) {
      if (ids.length < 2) continue;
      kept.push({ name, reason, tabIds: ids, windowId });
      for (const id of ids) available.delete(id);
    }
  }
  return kept;
}
