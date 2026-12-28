import { autopilotIntro, autopilotState } from '../autopilot/chrome-autopilot-store';
import { introToShow } from '../autopilot/start/intro';
import { isFocusing } from '../focus-mode/focus-tabs';
import { savedTasks } from '../tab-groups/chrome-saved-tasks';
import { createTabGroups } from '../tab-groups/create-tab-groups';
import { readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import { findTabsToMove, toAnswers, type Moves } from './apply-moves';
import { dailyQuestion, taskAnswers } from './chrome-task-answers';
import { findTasksToCheck, type TaskToCheck } from './daily-question';

/**
 * The question to show now, if there is one. Call it only when the user can see the page, because
 * it uses up the question of the day. Waits while they focus, or have Autopilot's offer or notice
 * to answer, so there is one thing to answer at a time.
 */
export async function loadQuestion(): Promise<TaskToCheck | undefined> {
  if (!(await dailyQuestion.isOn()) || (await isFocusing())) return undefined;
  const [intro, { isOn }] = await Promise.all([autopilotIntro.load(), autopilotState.load()]);
  if (introToShow(intro, isOn)) return undefined;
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
 * Saves where the user said each page belongs, then takes tabs out of the wrong tab group, and into
 * the right one if it is open in their window.
 */
export async function answerQuestion(question: TaskToCheck, moves: Moves): Promise<void> {
  // First, so an answer is kept even if Chrome won't move a tab.
  await taskAnswers.add(toAnswers(question, moves));
  await dailyQuestion.close();
  const openTabs = await readTabsWithTasks();
  for (const { to, tabIds } of findTabsToMove(openTabs, question.task, moves)) {
    await browser.tabs.ungroup(tabIds as [number, ...number[]]);
    if (to === null) continue;
    await createTabGroups(
      { name: to, tabIds, reason: '' },
      openTabs.map((tab) => (tabIds.includes(tab.id) ? { ...tab, isGrouped: false } : tab)),
    );
  }
}
