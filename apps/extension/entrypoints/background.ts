import { watchAutopilot } from '../autopilot/watch-autopilot';
import { watchSnoozedTabs } from '../park-list/watch-snoozed-tabs';
import { watchTabBudget } from '../tab-budget/watch-tab-budget';
import { watchTabsInView } from '../open-tabs/watch-tabs-in-view';
import { moveParkedTabsOnce } from '../sessions/chrome-sessions';
import { watchTabsToSort } from '../tab-groups/watch-tabs-to-sort';
import { watchMovedTabs } from '../task-answers/watch-moved-tabs';
import { watchReplacedTabs } from '../tab-cleanup/watch-replaced-tabs';

// Chrome stops the service worker when idle and restarts it for events. It only delivers them to
// listeners added straight away, so add them all here, before any waiting.
export default defineBackground(() => {
  watchTabsInView();
  watchTabBudget();
  watchAutopilot();
  watchTabsToSort();
  watchReplacedTabs();
  watchMovedTabs();
  watchSnoozedTabs();
  // The parked list shows damage to the user where it is read, so it isn't reported here too.
  moveParkedTabsOnce().catch((e: unknown) => console.error('Moving parked tabs failed:', e));
});
