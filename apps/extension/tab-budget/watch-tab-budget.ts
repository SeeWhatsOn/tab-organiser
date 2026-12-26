import { checkTabs } from '@tab-organiser/suggestions';
import { isActive } from '../autopilot/autopilot-state';
import {
  AUTOPILOT_KEY,
  autopilotState,
  STEPS_KEY,
  stepSettings,
} from '../autopilot/chrome-autopilot-store';
import { isFocusing } from '../focus-mode/focus-tabs';
import { errorMessage } from '../messages/error-message';
import { countParkedTabs, parkOpenTabs } from '../park-list/park-open-tabs';
import { TASKS_KEY } from '../tab-groups/chrome-saved-tasks';
import { readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import { countQuietly, weeklyRecap } from '../weekly-recap/chrome-weekly-recap';
import { createBrowserStart } from './browser-start';
import { BUDGET_SETTINGS_KEY, budgetSettings } from './chrome-budget-settings';
import { overBudgetNudge } from './chrome-over-budget-nudge';
import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { drawBadge } from './draw-badge';
import { createDuplicateCatch } from './duplicate-catch';
import { NUDGE, showDuplicate, showOverBudget, showParkResult } from './nudge-notifications';
import { describeShortfall } from './park-shortfall';
import { readOpenTabs } from '../open-tabs/read-open-tabs';

/** Waits for a burst to finish, such as a folder of bookmarks opening, so it counts every tab. */
const BADGE_PAUSE_MS = 100;
const NUDGE_PAUSE_MS = 1000;

const browserStart = createBrowserStart(chromeSavedValue('session', 'browserStartedAt'));
const duplicates = createDuplicateCatch({
  watched: chromeSavedValue('session', 'newTabs'),
  offered: chromeSavedValue('session', 'duplicateOffer'),
  dismissed: chromeSavedValue('session', 'dismissedDuplicates'),
});

/** Keeps the badge current and shows nudges. Call once, as the service worker starts. */
export function watchTabBudget(): void {
  const refreshBadge = afterPause(BADGE_PAUSE_MS, () => inTurn(updateBadge));
  const checkBudget = afterPause(NUDGE_PAUSE_MS, () => inTurn(offerToPark));

  // Chrome clears the badge when it restarts, and waking for these events starts the clock that
  // tells restored tabs from new ones.
  browser.runtime.onStartup.addListener(() => inTurn(noteBrowserStart));
  browser.runtime.onInstalled.addListener(() => inTurn(noteBrowserStart));
  refreshBadge();

  browser.storage.local.onChanged.addListener((changes) => {
    if ([BUDGET_SETTINGS_KEY, AUTOPILOT_KEY, STEPS_KEY, TASKS_KEY].some((key) => key in changes)) {
      refreshBadge();
    }
  });

  browser.tabs.onCreated.addListener((tab) => {
    refreshBadge();
    inTurn(async () => {
      if (await browserStart.isStarting(Date.now())) return;
      if (tab.id !== undefined) await duplicates.opened({ id: tab.id, incognito: tab.incognito });
      checkBudget();
    });
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    refreshBadge();
    inTurn(async () => {
      if (await duplicates.closed(tabId)) await browser.notifications.clear(NUDGE.duplicate);
    });
  });
  browser.tabs.onReplaced.addListener((newId, oldId) => {
    inTurn(() => duplicates.replaced(oldId, newId));
  });
  browser.tabs.onUpdated.addListener((tabId, { status }) => {
    if (status !== 'complete') return;
    // The new page can have another task.
    refreshBadge();
    inTurn(() => offerOpenTab(tabId));
  });

  browser.notifications.onButtonClicked.addListener((id, buttonIndex) => {
    inTurn(() => (buttonIndex === 0 ? accept(id) : dismiss(id)));
  });
  browser.notifications.onClicked.addListener((id) => {
    // A click on the text is too vague to park tabs, but switching tabs is harmless.
    inTurn(async () => {
      if (id === NUDGE.duplicate) await accept(id);
      else await browser.notifications.clear(id);
    });
  });
  browser.notifications.onClosed.addListener((id, byUser) => {
    if (byUser) inTurn(() => dismiss(id));
  });
}

async function noteBrowserStart(): Promise<void> {
  await browserStart.isStarting(Date.now());
}

async function updateBadge(): Promise<void> {
  const openTabs = await readOpenTabs();
  await countQuietly(weeklyRecap.recordPeak(openTabs.length, Date.now()));
  await countParkedTabs();
  // The count needs no protected sites, so it still shows when those are damaged.
  const { settings } = await budgetSettings.loadForEditing();
  const use = checkTabs({
    tabs: await readTabsWithTasks(),
    now: Date.now(),
    budget: settings,
  });
  const autopilot = await autopilotState.load();
  await drawBadge(use, autopilot, Date.now());
  const isOfferOver =
    use.tabs.over + use.tasks.over === 0 ||
    !settings.nudges ||
    (await isParkingForUser()) ||
    (await isFocusing());
  if (isOfferOver) await browser.notifications.clear(NUDGE.overBudget);
  if (!settings.nudges) await browser.notifications.clear(NUDGE.duplicate);
}

async function offerToPark(): Promise<void> {
  if (await isParkingForUser()) return;
  // The oldest tabs may be the ones the user is focusing on.
  if (await isFocusing()) return;
  const offer = await overBudgetNudge.offer(
    await readTabsWithTasks(),
    await budgetSettings.load(),
    Date.now(),
  );
  if (offer) await showOverBudget(offer);
}

/** Whether Autopilot parks tabs over budget itself. If not, the user is asked as usual. */
async function isParkingForUser(): Promise<boolean> {
  if (!isActive(await autopilotState.load(), Date.now())) return false;
  // Damaged steps stop Autopilot, so it isn't parking then.
  return (await stepSettings.loadForEditing()).park;
}

async function offerOpenTab(tabId: number): Promise<void> {
  // Switching tabs is safe for every tab, so damaged protected sites don't stop this.
  const { settings } = await budgetSettings.loadForEditing();
  if (await duplicates.loaded(tabId, await readOpenTabs(), settings, Date.now())) {
    await showDuplicate();
  }
}

async function accept(id: string): Promise<void> {
  await browser.notifications.clear(id);
  if (id === NUDGE.overBudget) await parkOffered();
  if (id === NUDGE.duplicate) await switchToOpenTab();
}

async function dismiss(id: string): Promise<void> {
  await browser.notifications.clear(id);
  if (id === NUDGE.overBudget) await overBudgetNudge.dismiss(Date.now());
  if (id === NUDGE.duplicate) await duplicates.dismiss(Date.now());
}

async function parkOffered(): Promise<void> {
  try {
    const settings = await budgetSettings.load();
    const accepted = await overBudgetNudge.accept(await readTabsWithTasks(), settings, Date.now());
    if (!accepted) return;
    const result = await parkOpenTabs(accepted.parkIds, { keepActive: true });
    const shortfall = describeShortfall(accepted.offered, result);
    if (shortfall) await showParkResult(shortfall);
  } catch (e: unknown) {
    await showParkResult(`Could not park your tabs. ${errorMessage(e)}`);
  }
}

async function switchToOpenTab(): Promise<void> {
  const { settings } = await budgetSettings.loadForEditing();
  const tab = await duplicates.accept(await readOpenTabs(), settings, Date.now());
  if (!tab) return;
  await browser.tabs.update(tab.id, { active: true });
  if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
}

let lastTask: Promise<void> = Promise.resolve();

/** Runs tasks one at a time, so two events can't overwrite each other's saved state. */
function inTurn(task: () => Promise<void>): void {
  lastTask = lastTask
    .then(task)
    .catch((e: unknown) => console.error(`Tab budget: ${errorMessage(e)}`));
}

/** Delays an action until calls to it stop for a moment. */
function afterPause(ms: number, action: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(action, ms);
  };
}
