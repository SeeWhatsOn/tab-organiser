import { groupedTabs } from '../autopilot/groups/group-open-tabs';
import { parkList } from '../park-list/chrome-park-list';
import { errorMessage } from '../messages/error-message';
import { followTabInView } from '../open-tabs/read-open-tabs';
import { followTabPlace } from '../task-answers/chrome-tab-places';
import { closingTabs } from '../weekly-recap/chrome-weekly-recap';
import { followTabInUndo } from './close-and-reopen-tabs';

/**
 * Keeps saved tab ids right when Chrome gives an open tab a new one. Chrome 158 does this when a
 * tab goes to sleep, and without it the tab would look closed. Call as the service worker starts.
 */
export function watchReplacedTabs(): void {
  browser.tabs.onReplaced.addListener((newId, oldId) => {
    for (const follow of [
      parkList.replaceTabId,
      closingTabs.replaceTabId,
      followTabInUndo,
      followTabInView,
      groupedTabs.replaceTabId,
      followTabPlace,
    ]) {
      follow(oldId, newId).catch((e: unknown) => console.error(`Replaced tab: ${errorMessage(e)}`));
    }
  });
}
