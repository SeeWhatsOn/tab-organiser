import { checkTabs } from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';
import { createBrowserStart } from './browser-start';
import { budgetBadge } from './budget-badge';
import { createBudgetSettings } from './budget-settings';
import { BUDGET_SETTINGS_KEY, chromeBudgetSettingsStore } from './chrome-budget-settings-store';
import { chromeSavedValue } from './chrome-saved-value';
import { createDuplicateCatch } from './duplicate-catch';
import { NUDGE, showDuplicate, showOverBudget, showParkProblem } from './nudge-notifications';
import type { OpenTab } from './open-tab';
import { createOverBudgetNudge } from './over-budget-nudge';
import { parkOldest } from './park-oldest';

/** Waits for a burst to finish, such as a folder of bookmarks opening, so it counts every tab. */
const BADGE_PAUSE_MS = 100;
const NUDGE_PAUSE_MS = 1000;

const budgetSettings = createBudgetSettings(chromeBudgetSettingsStore);
const browserStart = createBrowserStart(chromeSavedValue('session', 'browserStartedAt'));
const overBudget = createOverBudgetNudge({
  quietUntil: chromeSavedValue('local', 'overBudgetQuietUntil'),
  offeredIds: chromeSavedValue('session', 'overBudgetOffer'),
});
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
    if (BUDGET_SETTINGS_KEY in changes) refreshBadge();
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
  browser.tabs.onUpdated.addListener((tabId, { status }) => {
    if (status === 'complete') inTurn(() => offerOpenTab(tabId));
  });

  browser.notifications.onButtonClicked.addListener((id, buttonIndex) => {
    const isLastButton = buttonIndex === (id === NUDGE.overBudget && !parkOldest ? 0 : 1);
    inTurn(() => (isLastButton ? dismiss(id) : accept(id)));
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
  // The count needs no protected sites, so it still shows when those are damaged.
  const { settings } = await budgetSettings.loadForEditing();
  const { tabs: use } = checkTabs({
    tabs: await readOpenTabs(),
    now: Date.now(),
    budget: { maxTabs: settings.maxTabs },
  });
  const { text, background, color, title } = budgetBadge(use);
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color: background }),
    browser.action.setBadgeTextColor({ color }),
    browser.action.setTitle({ title }),
  ]);
  if (use.over === 0 || !settings.nudges) await browser.notifications.clear(NUDGE.overBudget);
  if (!settings.nudges) await browser.notifications.clear(NUDGE.duplicate);
}

async function offerToPark(): Promise<void> {
  const offer = await overBudget.offer(
    await readOpenTabs(),
    await budgetSettings.load(),
    Date.now(),
  );
  if (offer) await showOverBudget(offer, parkOldest !== undefined);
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
  if (id === NUDGE.overBudget) await overBudget.dismiss(Date.now());
  if (id === NUDGE.duplicate) await duplicates.dismiss(Date.now());
}

async function parkOffered(): Promise<void> {
  if (!parkOldest) return;
  try {
    const settings = await budgetSettings.load();
    const tabIds = await overBudget.accept(await readOpenTabs(), settings, Date.now());
    if (tabIds.length > 0) await parkOldest(tabIds);
  } catch (e: unknown) {
    await showParkProblem(errorMessage(e));
  }
}

async function switchToOpenTab(): Promise<void> {
  const { settings } = await budgetSettings.loadForEditing();
  const tab = await duplicates.accept(await readOpenTabs(), settings, Date.now());
  if (!tab) return;
  await browser.tabs.update(tab.id, { active: true });
  if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
}

async function readOpenTabs(): Promise<OpenTab[]> {
  const tabs = await browser.tabs.query({});
  return tabs.flatMap((tab) => {
    if (tab.id === undefined) return [];
    const { id, url = '', title = '', lastAccessed, pinned, audible = false, windowId } = tab;
    const { active, incognito } = tab;
    return { id, url, title, lastAccessed, pinned, audible, windowId, active, incognito };
  });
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
