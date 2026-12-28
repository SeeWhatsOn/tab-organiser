import { compareTexts, createAi, createDecide, type Ai, type Decide } from '@tab-organiser/ai';
import {
  applySavedTasks,
  sortTasks,
  withAnswers,
  type SavedTasks,
  type TaskSort,
} from '@tab-organiser/suggestions';
import { backgroundConsent } from '../ai-provider/chrome-background-consent';
import { providerChoice } from '../ai-provider/chrome-provider-choice';
import { loadDecisionModel } from '../ai-provider/decision-choice';
import { getProviderStatus } from '../ai-provider/provider-status';
import { findReadyAi } from '../ai-provider/ready-ai';
import { budgetSettings } from '../tab-budget/chrome-budget-settings';
import { taskAnswers } from '../task-answers/chrome-task-answers';
import { describeTaskCards, noteSortedTabs, taskCards } from '../task-cards/chrome-task-cards';
import type { OpenTab } from '../open-tabs/open-tab';
import { readOpenTabs } from '../open-tabs/read-open-tabs';
import { savedTasks } from './chrome-saved-tasks';
import { unsentSites } from './unsent-sites';

/** Chrome stops a service worker after 30 seconds without a call to an extension API. */
const KEEP_ALIVE_MS = 20_000;

/**
 * Sorts the open tabs into tasks with the user's chosen model, and the decision model if one is on,
 * and saves each part as it finishes. Works in the popup and the service worker. Only pages without
 * a saved task are sent. If a local model isn't ready, Chrome's own AI sorts instead. If that isn't
 * ready either, only saved tasks and clear matches are used, and `ai` is "off". Incognito tabs are neither sent nor saved. Fails, with nothing sent, if the
 * protected sites or the task cards can't be read. Set `inBackground` when nobody opened a page for it: then a model
 * that isn't on this computer is only used if the user agreed to that.
 */
export async function sortOpenTabs({ inBackground = false } = {}): Promise<TaskSort> {
  // One at a time across the popup and the service worker, so no page is sent by both.
  return await navigator.locks.request('sortTasks', async () => {
    const tabs = (await readTabsWithGroupNames()).filter(({ incognito }) => !incognito);
    const { protectedSites } = await budgetSettings.load();
    const chosen = await providerChoice.load();
    const { toUse, isBackup } = await findReadyAi(chosen, getProviderStatus);
    const settings = toUse ?? chosen;
    // Checked on the same settings the request uses, so a new provider can't slip in between.
    const mayAsk = !inBackground || (await backgroundConsent.isGiven(settings));
    // The decision model runs in Ollama too. If that has stopped, asking it would stop the sort.
    const decision = isBackup ? undefined : await loadDecisionModel();
    const openUrls = tabs.map(({ url }) => url);
    const save = (found: SavedTasks) => savedTasks.save(found, openUrls, Date.now());
    const answers = await taskAnswers.list();
    const known = await savedTasks.load(Date.now());
    // Before the sort too, so a new tab can join a group or session made since the last one.
    // Names only an answer has are left out, because the user may have typed them.
    await noteSortedTabs({
      tabs: applySavedTasks(tabs, withAnswers(known, answers)),
      modelNames: modelNamesIn(known),
      now: Date.now(),
    });
    // Cards say which names are private, so nothing is sent if they can't be read.
    const cards = await taskCards.list();
    const saved = await savedTasks.load(Date.now());
    const ai = toUse && mayAsk ? keepingAwake<Ai>(createAi(settings)) : undefined;
    const unsent = unsentSites(settings, protectedSites);
    const result = await sortTasks({
      tabs,
      saved,
      cards,
      answers,
      compareTexts,
      ai,
      // If it fails, nothing is sorted, and its message says what to fix.
      decide: decision && keepingAwake<Decide>(createDecide(decision, location.origin)),
      startWithSample: true,
      unsentSites: unsent,
      // Straight away, because closing the popup stops the sort half way.
      onFound: save,
    });
    await save(result.found);
    await noteSortedTabs({
      tabs: result.tabs,
      modelNames: [...modelNamesIn(saved), ...modelNamesIn(result.found)],
      covers: result.covers,
      now: Date.now(),
    });
    // Only the decision model reads this. Not awaited, so the groups show without waiting for it.
    if (ai && decision) {
      describeTaskCards(ai, unsent).catch((e: unknown) =>
        console.error('Describing the task cards failed:', e),
      );
    }
    return result;
  });
}

/** Only names a model gave are saved for pages, or names from a card that says who gave them. */
function modelNamesIn(tasks: SavedTasks): string[] {
  return [...tasks.values()].filter((task) => typeof task === 'string');
}

/** Reads the open tabs with the tasks that are already known. Never asks a model. */
export async function readTabsWithTasks(): Promise<OpenTab[]> {
  const [tabs, saved, answers] = await Promise.all([
    readTabsWithGroupNames(),
    savedTasks.load(Date.now()),
    taskAnswers.list(),
  ]);
  return applySavedTasks(tabs, withAnswers(saved, answers));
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
