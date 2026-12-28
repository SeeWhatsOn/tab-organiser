import {
  isSameTask,
  keepGroupable,
  type GroupSuggestion,
  type TabSnapshot,
} from '@tab-organiser/suggestions';
import { makePlannedMove } from '../task-answers/chrome-tab-places';

/** How many tabs were grouped, and how many of those joined a group that was already open. */
export type GroupedCounts = { grouped: number; joined: number };

/**
 * Groups the tabs of an accepted suggestion. They join an open Chrome tab group with the same name
 * in their window, or get a new one.
 * `openTabs` must be fresh, because tabs can be closed, moved, pinned or grouped after the
 * suggestion was made. Tabs stay in their own window, and tabs in other groups are left alone.
 */
export async function createTabGroups(
  suggestion: GroupSuggestion,
  openTabs: TabSnapshot[],
): Promise<GroupedCounts> {
  const counts = { grouped: 0, joined: 0 };
  const openGroups = (await browser.tabGroups.query({})).map(({ title = '', windowId }) => ({
    name: title,
    windowId,
  }));
  for (const { name, tabIds, windowId } of keepGroupable([suggestion], openTabs, openGroups)) {
    const [first, ...rest] = tabIds;
    if (first === undefined) continue;
    const openGroupId = await findGroup(name, windowId);
    if (openGroupId !== undefined) {
      await makePlannedMove(tabIds, name, () =>
        browser.tabs.group({ tabIds: [first, ...rest], groupId: openGroupId }),
      );
      counts.joined += tabIds.length;
    } else {
      const groupId = await makePlannedMove(tabIds, name, () =>
        browser.tabs.group({
          tabIds: [first, ...rest],
          // Without this, Chrome moves the tabs to the current window.
          createProperties: { windowId },
        }),
      );
      await browser.tabGroups.update(groupId, { title: name });
    }
    counts.grouped += tabIds.length;
  }
  return counts;
}

/** The open group with this name. Only in this window, because joining another moves the tabs. */
async function findGroup(name: string, windowId?: number): Promise<number | undefined> {
  if (windowId === undefined) return undefined;
  const groups = await browser.tabGroups.query({ windowId });
  return groups.find(({ title }) => isSameTask(title, name))?.id;
}
