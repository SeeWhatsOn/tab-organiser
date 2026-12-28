import { isSameTask, pageKey, type TaskAnswer } from '@tab-organiser/suggestions';
import type { TabToCheck, TaskToCheck } from './daily-question';

/** The right task for each address the user said is wrong, or null if none fits. */
export type Moves = ReadonlyMap<string, string | null>;

/** Turns the user's choices into answers. Pages they didn't move are right as they are. */
export function toAnswers({ task, tabs }: TaskToCheck, moves: Moves): TaskAnswer[] {
  return tabs.map(({ url, title }) => {
    const right = moves.get(url);
    return right === undefined ? { url, title, task } : { url, title, task: right, notTask: task };
  });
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
