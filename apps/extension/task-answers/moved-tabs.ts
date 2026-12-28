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

/**
 * Where a tab was when last looked at. `task` is the last named group it was in. `movedFrom` is the
 * task it left for the group it is in now. It is kept because the user may still be naming that group.
 */
export type TabPlace = { groupId?: number; task?: string; movedFrom?: string; url: string };

/** Where each tab was, by its id. */
export type TabPlaces = Record<number, TabPlace>;

/**
 * A tab that went from one named group to another. `isNewName` means it was found before, and its
 * group has another name since.
 */
export type MovedTab = { tab: GroupedTab; from: string; to: string; isNewName: boolean };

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
    const from = leftTask(place, tab);
    after[id] = {
      url,
      ...(groupId !== undefined && { groupId }),
      ...(task && { task }),
      // Back in its old task, a new name for the group is only a new name.
      ...(from && !isSameTask(from, groupTitle) && { movedFrom: from }),
    };
    if (from && groupTitle && !isSameTask(place?.task, groupTitle)) {
      const isNewName = place?.groupId === groupId && !isSameTask(place?.task, from);
      moved.push({ tab, from, to: groupTitle, isNewName });
    }
  }
  return { moved, after };
}

/** The task the tab left for the group it is in now, if it did. */
function leftTask(place: TabPlace | undefined, { groupId, url }: GroupedTab): string | undefined {
  if (groupId === undefined || place === undefined) return undefined;
  if (place.groupId === groupId) return place.url === url ? place.movedFrom : undefined;
  // Another page by now, if it changed while the tab was in no group.
  return place.groupId === undefined && place.url !== url ? undefined : place.task;
}
