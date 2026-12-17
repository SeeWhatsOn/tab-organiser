import {
  compareTexts,
  createAi,
  getModelStatus,
  type Ai,
  type ModelSettings,
} from '@tab-organiser/ai';
import { applySavedTopics, sortTopics, type TopicSort } from '@tab-organiser/suggestions';
import { chromeProviderStore } from '../ai-provider/chrome-provider-store';
import { createProviderChoice } from '../ai-provider/provider-choice';
import { createBudgetSettings } from '../tab-budget/budget-settings';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import type { OpenTab } from '../tab-budget/open-tab';
import { readOpenTabs } from '../tab-budget/read-open-tabs';
import { savedTopics } from './chrome-saved-topics';
import { unsentSites } from './unsent-sites';

/** Gemini Nano sometimes never answers. A new request can work, so it gets one more try. */
const NANO_LIMITS = { waitMs: 60_000, tries: 2 };
/** Other models can be slow, and asking again can cost money. */
const OTHER_LIMITS = { waitMs: 5 * 60_000, tries: 1 };
/** Chrome stops a service worker after 30 seconds without a call to an extension API. */
const KEEP_ALIVE_MS = 20_000;

const budgetSettings = createBudgetSettings(chromeBudgetSettingsStore);
const providerChoice = createProviderChoice(chromeProviderStore);

/**
 * Sorts the open tabs into topics with the user's chosen model, and saves the result. Works in the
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
    const result = await sortTopics({
      tabs,
      saved: await savedTopics.load(Date.now()),
      compareTexts,
      ai: isReady ? withinLimits(createAi(settings), settings) : undefined,
      unsentSites: unsentSites(settings, protectedSites),
    });
    const openUrls = tabs.map(({ url }) => url);
    await savedTopics.save(result.found, openUrls, Date.now());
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

/** Gives up on a reply that never comes. Keeps the service worker running until there is one. */
function withinLimits(ai: Ai, { provider }: ModelSettings): Ai {
  const { waitMs, tries } = provider === 'chrome-nano' ? NANO_LIMITS : OTHER_LIMITS;
  return async (prompt, options) => {
    const keepAlive = setInterval(() => void browser.runtime.getPlatformInfo(), KEEP_ALIVE_MS);
    try {
      for (let left = tries; left > 0; left--) {
        const reply = await orUndefinedAfter(waitMs, ai(prompt, options));
        if (reply !== undefined) return reply;
      }
      throw new Error('The AI took too long to answer.');
    } finally {
      clearInterval(keepAlive);
    }
  };
}

async function orUndefinedAfter<T>(ms: number, work: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
