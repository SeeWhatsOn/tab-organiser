import { isSameTask } from '@tab-organiser/suggestions';

/** A tab with its Chrome tab group. */
export type GroupedTab = {
  id: number;
  url: string;
  title: string;
  /** Left out if it is in no group. */
  groupId?: number;
  /** Left out if the group has no name. */
  groupTitle?: string;
};

/** Where a tab was when last looked at. `task` is the last named group it was in. */
export type TabPlace = { groupId?: number; task?: string; url: string };

/** Where each tab was, by its id. */
export type TabPlaces = Record<number, TabPlace>;

/** A tab that went from one named group to another. */
export type MovedTab = { tab: GroupedTab; from: string; to: string };

/**
 * Compares the tabs with where they were. Only a move between two named groups counts, because
 * only that says both which task was wrong and which is right.
 */
export function findMovedTabs(
  before: TabPlaces,
  tabs: readonly GroupedTab[],
): { moved: MovedTab[]; after: TabPlaces } {
  const moved: MovedTab[] = [];
  const after: TabPlaces = {};
  for (const tab of tabs) {
    const { id, url, groupId, groupTitle } = tab;
    const place = before[id];
    // A tab left outside a group for a while may show something else by now.
    const isNewPage = groupId === undefined && place?.groupId === undefined && place?.url !== url;
    const task = groupTitle ?? (isNewPage ? undefined : place?.task);
    after[id] = { url, ...(groupId !== undefined && { groupId }), ...(task && { task }) };
    if (!place?.task || !groupTitle || place.groupId === groupId) continue;
    if (place.groupId === undefined && place.url !== url) continue;
    if (!isSameTask(place.task, groupTitle)) {
      moved.push({ tab, from: place.task, to: groupTitle });
    }
  }
  return { moved, after };
}
