import { errorMessage } from '../messages/error-message';
import { saveMovedTabs } from './chrome-tab-places';

/** A drag passes through other groups on its way, so wait until it has ended. */
const SETTLE_MS = 2000;

/** Notices tabs the user moves between tab groups. Call as the service worker starts. */
export function watchMovedTabs(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function checkSoon() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      saveMovedTabs().catch((e: unknown) => console.error(`Moved tabs: ${errorMessage(e)}`));
    }, SETTLE_MS);
  }
  browser.tabs.onCreated.addListener(checkSoon);
  browser.tabs.onUpdated.addListener((_id, changes) => {
    if (changes.groupId !== undefined) checkSoon();
  });
  // A new name isn't a move, so it has to be known before the next one.
  browser.tabGroups.onUpdated.addListener(checkSoon);
  checkSoon();
}
