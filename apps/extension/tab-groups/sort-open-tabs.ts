import {
  compareTexts,
  createAi,
  createDecide,
  getModelStatus,
  type Ai,
  type Decide,
} from '@tab-organiser/ai';
import {
  applySavedTasks,
  sortTasks,
  type SavedTasks,
  type TaskSort,
} from '@tab-organiser/suggestions';
import { backgroundConsent } from '../ai-provider/chrome-background-consent';
import { providerChoice } from '../ai-provider/chrome-provider-choice';
import { loadDecisionModel } from '../ai-provider/decision-choice';
import { budgetSettings } from '../tab-budget/chrome-budget-settings';
import type { OpenTab } from '../open-tabs/open-tab';
import { readOpenTabs } from '../open-tabs/read-open-tabs';
import { savedTasks } from './chrome-saved-tasks';
import { unsentSites } from './unsent-sites';

/** Chrome stops a service worker after 30 seconds without a call to an extension API. */
const KEEP_ALIVE_MS = 20_000;

/**
 * Sorts the open tabs into tasks with the user's chosen model, and the decision model if one is on,
 * and saves each part as it finishes. Works in the popup and the service worker. Only pages without
 * a saved task are sent. If the model isn't ready, only saved tasks and clear matches are used, and
 * `ai` is "off". Incognito tabs are neither sent nor saved. Fails, with nothing sent, if the
 * protected sites can't be read. Set `inBackground` when nobody opened a page for it: then a model
 * that isn't on this computer is only used if the user agreed to that.
 */
export async function sortOpenTabs({ inBackground = false } = {}): Promise<TaskSort> {
  // One at a time across the popup and the service worker, so no page is sent by both.
  return await navigator.locks.request('sortTasks', async () => {
    const tabs = (await readTabsWithGroupNames()).filter(({ incognito }) => !incognito);
    const { protectedSites } = await budgetSettings.load();
    const settings = await providerChoice.load();
    // Checked on the same settings the request uses, so a new provider can't slip in between.
    const mayAsk = !inBackground || (await backgroundConsent.isGiven(settings));
    const isReady = mayAsk && (await getModelStatus(settings)).state === 'ready';
    const decision = await loadDecisionModel();
    const openUrls = tabs.map(({ url }) => url);
    const save = (found: SavedTasks) => savedTasks.save(found, openUrls, Date.now());
    const result = await sortTasks({
      tabs,
      saved: await savedTasks.load(Date.now()),
      compareTexts,
      ai: isReady ? keepingAwake<Ai>(createAi(settings)) : undefined,
      // If it fails, nothing is sorted, and its message says what to fix.
      decide: decision && keepingAwake<Decide>(createDecide(decision, location.origin)),
      unsentSites: unsentSites(settings, protectedSites),
      // Straight away, because closing the popup stops the sort half way.
      onFound: save,
    });
    await save(result.found);
    return result;
  });
}

/** Reads the open tabs with the tasks that are already known. Never asks a model. */
export async function readTabsWithTasks(): Promise<OpenTab[]> {
  const [tabs, saved] = await Promise.all([readTabsWithGroupNames(), savedTasks.load(Date.now())]);
  return applySavedTasks(tabs, saved);
}

/** The user named these groups, so the name is the task of every tab in them. */
async function readTabsWithGroupNames(): Promise<OpenTab[]> {
  const [tabs, chromeTabs, groups] = await Promise.all([
    readOpenTabs(),
    browser.tabs.query({}),
    browser.tabGroups.query({}),
  ]);
  const names = new Map(groups.map(({ id, title }) => [id, title?.trim() || undefined]));
  const groupIds = new Map(chromeTabs.map(({ id, groupId }) => [id, groupId]));
  return tabs.map((tab) => {
    const groupId = groupIds.get(tab.id) ?? browser.tabGroups.TAB_GROUP_ID_NONE;
    const isGrouped = groupId !== browser.tabGroups.TAB_GROUP_ID_NONE;
    const groupTitle = names.get(groupId);
    return {
      ...tab,
      isGrouped,
      task: groupTitle,
      ...(isGrouped && { groupId }),
      ...(groupTitle && { groupTitle }),
    };
  });
}

/** Keeps the service worker running until each reply or answer is there. */
export function keepingAwake<F extends (...args: never[]) => Promise<unknown>>(ask: F): F {
  return (async (...args: Parameters<F>) => {
    const keepAlive = setInterval(() => void browser.runtime.getPlatformInfo(), KEEP_ALIVE_MS);
    try {
      return await ask(...args);
    } finally {
      clearInterval(keepAlive);
    }
  }) as F;
}
