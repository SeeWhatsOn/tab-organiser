import { isSameTask, pageKey } from '@tab-organiser/suggestions';
import { autopilotIntro, autopilotState } from '../autopilot/chrome-autopilot-store';
import { isFocusing } from '../focus-mode/focus-tabs';
import type { OpenTab } from '../open-tabs/open-tab';
import { savedTasks } from '../tab-groups/chrome-saved-tasks';
import { createTabGroups } from '../tab-groups/create-tab-groups';
import { readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import { dailyQuestion, taskAnswers } from './chrome-task-answers';
import { findTasksToCheck, type TaskToCheck } from './daily-question';

/**
 * The question to show now, if there is one. Call it only when the user can see the page, because
 * it uses up the question of the day. Waits while they focus, or have Autopilot's offer or notice
 * to answer, so there is one thing to answer at a time.
 */
export async function loadQuestion(): Promise<TaskToCheck | undefined> {
  if (!(await dailyQuestion.isOn()) || (await isFocusing())) return undefined;
  const [{ offer, notice }, { isOn }] = await Promise.all([
    autopilotIntro.load(),
    autopilotState.load(),
  ]);
  if (offer === 'pending' || (notice === 'pending' && isOn)) return undefined;
  const now = Date.now();
  const [tabs, saved, answers] = await Promise.all([
    readTabsWithTasks(),
    savedTasks.load(now),
    taskAnswers.list(),
  ]);
  const toCheck = findTasksToCheck(tabs, saved, answers);
  const task = await dailyQuestion.next(
    toCheck.map((each) => each.task),
    now,
  );
  return toCheck.find((each) => each.task === task);
}

/**
 * Saves where the user said each page belongs, then moves tabs that are in the wrong tab group.
 * `moves` has the right task for each address that is wrong, or null if none fits. The other pages
 * are right as they are.
 */
export async function answerQuestion(
  { task, tabs }: TaskToCheck,
  moves: ReadonlyMap<string, string | null>,
): Promise<void> {
  // First, so an answer is kept even if Chrome won't move a tab.
  await taskAnswers.add(
    tabs.map(({ url, title }) => {
      const right = moves.get(url);
      return right === undefined
        ? { url, title, task }
        : { url, title, task: right, notTask: task };
    }),
  );
  await dailyQuestion.close();
  for (const target of new Set(moves.values())) {
    const pages = [...moves].filter(([, right]) => right === target).map(([url]) => pageKey(url));
    await moveOutOfGroup(task, target, (tab) => pages.includes(pageKey(tab.url)));
  }
}

/** Takes tabs out of the wrong group, and into the right one if it is open in their window. */
async function moveOutOfGroup(
  from: string,
  to: string | null,
  isWanted: (tab: OpenTab) => boolean,
): Promise<void> {
  const openTabs = await readTabsWithTasks();
  const tabIds = openTabs
    .filter((tab) => !tab.incognito && isSameTask(tab.groupTitle, from) && isWanted(tab))
    .map(({ id }) => id);
  if (tabIds.length === 0) return;
  await browser.tabs.ungroup(tabIds as [number, ...number[]]);
  if (to === null) return;
  await createTabGroups(
    { name: to, tabIds, reason: '' },
    openTabs.map((tab) => (tabIds.includes(tab.id) ? { ...tab, isGrouped: false } : tab)),
  );
}
