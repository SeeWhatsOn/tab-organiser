import { watchAutopilot } from '../autopilot/watch-autopilot';
import { watchSnoozedTabs } from '../park-list/watch-snoozed-tabs';
import { watchTabBudget } from '../tab-budget/watch-tab-budget';
import { watchTabsInView } from '../tab-budget/watch-tabs-in-view';
import { watchReplacedTabs } from '../tab-cleanup/watch-replaced-tabs';

// Chrome stops the service worker when idle and restarts it for events. It only delivers them to
// listeners added straight away, so add them all here, before any waiting.
export default defineBackground(() => {
  watchTabsInView();
  watchTabBudget();
  watchAutopilot();
  watchReplacedTabs();
  watchSnoozedTabs();
});
