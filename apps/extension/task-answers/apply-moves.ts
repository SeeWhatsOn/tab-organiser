import {
  isSameTask,
  pageKey,
  type GroupSuggestion,
  type TaskAnswer,
} from '@tab-organiser/suggestions';
import type { TabToCheck, TaskToCheck } from './daily-question';

/** The right task for each address the user said is wrong, or null if none fits. */
export type Moves = ReadonlyMap<string, string | null>;

/**
 * Turns the user's choices into answers. Pages they didn't move are right as they are, unless
 * `openTabs` shows one in another task by now: they moved it after the question was shown.
 */
export function toAnswers(
  { task, tabs }: TaskToCheck,
  moves: Moves,
  openTabs: readonly TabToCheck[],
): TaskAnswer[] {
  const elsewhere = new Set(
    openTabs.filter((tab) => !isSameTask(tab.task, task)).map(({ url }) => pageKey(url)),
  );
  return tabs.flatMap(({ url, title }): TaskAnswer[] => {
    const right = moves.get(url);
    if (right !== undefined) return [{ url, title, task: right, notTask: task }];
    return elsewhere.has(pageKey(url)) ? [] : [{ url, title, task }];
  });
}

/** Takes out tabs the user said belong elsewhere, as a suggestion can be older than the answer. */
export function keepAgreed(
  group: GroupSuggestion,
  tabs: readonly TabToCheck[],
  answers: readonly TaskAnswer[],
): GroupSuggestion {
  const tasks = new Map(answers.map(({ url, task }) => [pageKey(url), task]));
  const against = new Set(
    tabs
      .filter(({ url }) => {
        const task = tasks.get(pageKey(url));
        return task !== undefined && !isSameTask(task ?? '', group.name);
      })
      .map(({ id }) => id),
  );
  return { ...group, tabIds: group.tabIds.filter((id) => !against.has(id)) };
}

/** The tabs of moved pages that are still in the wrong tab group, by the task they go to. */
export function findTabsToMove(
  tabs: readonly (TabToCheck & { groupTitle?: string })[],
  from: string,
  moves: Moves,
): { to: string | null; tabIds: number[] }[] {
  const byPage = new Map([...moves].map(([url, to]) => [pageKey(url), to]));
  const byTarget = new Map<string | null, number[]>();
  for (const { id, url, groupTitle, incognito } of tabs) {
    const to = byPage.get(pageKey(url));
    if (to === undefined || incognito || !isSameTask(groupTitle, from)) continue;
    byTarget.set(to, [...(byTarget.get(to) ?? []), id]);
  }
  return [...byTarget].map(([to, tabIds]) => ({ to, tabIds }));
}
