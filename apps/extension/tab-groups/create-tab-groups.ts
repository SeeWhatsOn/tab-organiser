import { keepGroupable, type GroupSuggestion, type TabSnapshot } from '@tab-organiser/suggestions';

/**
 * Creates a Chrome tab group from an accepted suggestion, and returns how many tabs were grouped.
 * `openTabs` must be fresh, because tabs can be closed, moved, pinned or grouped after the
 * suggestion was made. Tabs stay in their own window, and tabs in other groups are left alone.
 */
export async function createTabGroups(
  suggestion: GroupSuggestion,
  openTabs: TabSnapshot[],
): Promise<number> {
  let grouped = 0;
  for (const { name, tabIds, windowId } of keepGroupable([suggestion], openTabs)) {
    const [first, ...rest] = tabIds;
    if (first === undefined) continue;
    const groupId = await browser.tabs.group({
      tabIds: [first, ...rest],
      // Without this, Chrome moves the tabs to the current window.
      createProperties: { windowId },
    });
    await browser.tabGroups.update(groupId, { title: name });
    grouped += tabIds.length;
  }
  return grouped;
}
