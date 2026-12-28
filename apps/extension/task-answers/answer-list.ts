import { isSameTask, pageKey, type TaskAnswer } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

const MAX_ANSWERS = 500;

/** Where the user said pages belong. The latest answer comes last. */
export type AnswerList = {
  /** Damaged answers are left out. */
  list(): Promise<TaskAnswer[]>;
  /** Adds answers. A new one about a page replaces the old one. */
  add(answers: readonly TaskAnswer[]): Promise<void>;
  /** Gives a task its new name. Without one, the answers that put pages in it are deleted. */
  renameTask(name: string, newName: string | undefined): Promise<void>;
  clear(): Promise<void>;
};

/** Creates the answers on top of a store. */
export function createAnswerList(store: SharedValue): AnswerList {
  const list = async () => readAnswers(await store.get());
  const change = (edit: (answers: TaskAnswer[]) => TaskAnswer[]) =>
    store.inTurn(async () => store.set(edit(await list())));
  return {
    list,
    add: (added) =>
      change((before) => {
        const byPage = new Map(before.map((answer) => [pageKey(answer.url), answer]));
        for (const answer of added) {
          const page = pageKey(answer.url);
          if (page === undefined) continue;
          const earlier = byPage.get(page);
          const isRepeat =
            answer.notTask === undefined &&
            earlier?.notTask !== undefined &&
            isSameTask(earlier.task ?? '', answer.task ?? '');
          byPage.delete(page);
          byPage.set(page, isRepeat ? { ...answer, notTask: earlier.notTask } : answer);
        }
        return withinLimit([...byPage.values()]);
      }),
    renameTask: (name, newName) =>
      change((before) =>
        before.flatMap(({ notTask, ...answer }): TaskAnswer[] => {
          const isInTask = isSameTask(answer.task ?? '', name);
          if (isInTask && newName === undefined) return [];
          const wasIn = isSameTask(notTask, name) ? (newName ?? notTask) : notTask;
          return [
            {
              ...answer,
              ...(isInTask && newName !== undefined && { task: newName }),
              ...(wasIn !== undefined && { notTask: wasIn }),
            },
          ];
        }),
      ),
    clear: () => store.inTurn(() => store.set([])),
  };
}

/** Drops the oldest that only said yes first, because a correction must not be forgotten. */
function withinLimit(answers: TaskAnswer[]): TaskAnswer[] {
  const extra = answers.length - MAX_ANSWERS;
  if (extra <= 0) return answers;
  const dropFirst = answers.toSorted(
    (a, b) => Number(a.notTask !== undefined) - Number(b.notTask !== undefined),
  );
  const dropped = new Set(dropFirst.slice(0, extra));
  return answers.filter((answer) => !dropped.has(answer));
}

function readAnswers(stored: unknown): TaskAnswer[] {
  return Array.isArray(stored) ? (stored as unknown[]).filter(isAnswer) : [];
}

function isAnswer(value: unknown): value is TaskAnswer {
  if (typeof value !== 'object' || value === null) return false;
  const { url, title, task, notTask }: Record<string, unknown> = { ...value };
  return (
    typeof url === 'string' &&
    pageKey(url) !== undefined &&
    typeof title === 'string' &&
    (task === null || (typeof task === 'string' && task.trim() !== '')) &&
    (notTask === undefined || typeof notTask === 'string')
  );
}
