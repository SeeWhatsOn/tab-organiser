import {
  compareTexts,
  createAi,
  createDecide,
  getModelStatus,
  type Ai,
  type Decide,
} from '@tab-organiser/ai';
import {
  applySavedTopics,
  sortTopics,
  type SavedTopics,
  type TopicSort,
} from '@tab-organiser/suggestions';
import { chromeProviderStore } from '../ai-provider/chrome-provider-store';
import { loadDecisionModel } from '../ai-provider/decision-choice';
import { createProviderChoice } from '../ai-provider/provider-choice';
import { createBudgetSettings } from '../tab-budget/budget-settings';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import type { OpenTab } from '../open-tabs/open-tab';
import { readOpenTabs } from '../open-tabs/read-open-tabs';
import { savedTopics } from './chrome-saved-topics';
import { unsentSites } from './unsent-sites';

/** Chrome stops a service worker after 30 seconds without a call to an extension API. */
const KEEP_ALIVE_MS = 20_000;

const budgetSettings = createBudgetSettings(chromeBudgetSettingsStore);
const providerChoice = createProviderChoice(chromeProviderStore);

/**
 * Sorts the open tabs into topics with the user's chosen model, and the decision model if one is on, and saves each part as it finishes. Works in the
 * popup and the service worker. Only pages without a saved topic are sent. If the model isn't ready,
 * only saved topics and clear matches are used, and `ai` is "off". Incognito tabs are neither sent nor saved.
 * Fails, with nothing sent, if the protected sites can't be read.
 */
export async function sortOpenTabs(): Promise<TopicSort> {
  // One at a time across the popup and the service worker, so no page is sent by both.
  return await navigator.locks.request('sortTopics', async () => {
    const tabs = (await readTabsWithGroupNames()).filter(({ incognito }) => !incognito);
    const { protectedSites } = await budgetSettings.load();
    const settings = await providerChoice.load();
    const isReady = (await getModelStatus(settings)).state === 'ready';
    const decision = await loadDecisionModel();
    const openUrls = tabs.map(({ url }) => url);
    const save = (found: SavedTopics) => savedTopics.save(found, openUrls, Date.now());
    const result = await sortTopics({
      tabs,
      saved: await savedTopics.load(Date.now()),
      compareTexts,
      ai: isReady ? keepingAwake(createAi(settings)) : undefined,
      // If it fails, nothing is sorted, and its message says what to fix.
      decide: decision && keepingAwakeToDecide(createDecide(decision, location.origin)),
      unsentSites: unsentSites(settings, protectedSites),
      // Straight away, because closing the popup stops the sort half way.
      onFound: save,
    });
    await save(result.found);
    return result;
  });
}

/** Reads the open tabs with the topics that are already known. Never asks a model. */
export async function readTabsWithTopics(): Promise<OpenTab[]> {
  const [tabs, saved] = await Promise.all([readTabsWithGroupNames(), savedTopics.load(Date.now())]);
  return applySavedTopics(tabs, saved);
}

/** The user named these groups, so the name is the topic of every tab in them. */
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
    return { ...tab, isGrouped, topic: names.get(groupId) };
  });
}

/** Keeps the service worker running until each answer is there. */
function keepingAwakeToDecide(decide: Decide): Decide {
  return async (state, questions) => {
    const keepAlive = setInterval(() => void browser.runtime.getPlatformInfo(), KEEP_ALIVE_MS);
    try {
      return await decide(state, questions);
    } finally {
      clearInterval(keepAlive);
    }
  };
}

/** Keeps the service worker running until each reply is there. */
function keepingAwake(ai: Ai): Ai {
  return async (prompt, options) => {
    const keepAlive = setInterval(() => void browser.runtime.getPlatformInfo(), KEEP_ALIVE_MS);
    try {
      return await ai(prompt, options);
    } finally {
      clearInterval(keepAlive);
    }
  };
}
