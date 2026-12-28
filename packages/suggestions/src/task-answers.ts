import { pageKey } from './same-page';
import type { SavedTasks } from './sort-tasks';

/** Where the user said a page belongs. No model or word match may change it. */
export type TaskAnswer = {
  url: string;
  title: string;
  /** The right task. Null if it fits none. */
  task: string | null;
  /** The task it was wrongly in, if this was a correction. */
  notTask?: string;
};

/** Puts the user's answers over the saved tasks, for `applySavedTasks`. */
export function withAnswers(saved: SavedTasks, answers: readonly TaskAnswer[]): SavedTasks {
  const known = new Map(saved);
  for (const { url, task } of answers) {
    const key = pageKey(url);
    if (key !== undefined) known.set(key, task ?? { timesSent: 0, isAnswer: true });
  }
  return known;
}
