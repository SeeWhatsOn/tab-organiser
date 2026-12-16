import { recheckMerge, type MergeSuggestion } from '@tab-organiser/suggestions';
import { closeTabs } from './close-and-reopen-tabs';
import type { CloseCounts } from './last-close';

/**
 * Closes the extra tabs of an accepted merge, so undo can bring them back. Returns undefined, with
 * nothing closed, if the tab to keep has gone or any page in the merge has moved on.
 */
export async function closeMergedTabs(merge: MergeSuggestion): Promise<CloseCounts | undefined> {
  const openTabs = (await browser.tabs.query({})).flatMap(({ id, url = '', pendingUrl }) =>
    // A tab that is loading another page counts as already there.
    id === undefined ? [] : { id, url: pendingUrl || url },
  );
  const current = recheckMerge(merge, openTabs);
  return current && closeTabs(current.close.map(({ tabId }) => tabId));
}
