import { isSameTask, pageKey, type SavedTasks, type TaskAnswer } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

const DAY_MS = 24 * 60 * 60_000;
/** Enough to go round every open task before asking about one again. */
const MAX_REMEMBERED = 20;

/** What is needed of an open tab to ask about it. */
export type TabToCheck = {
  id: number;
  url: string;
  title: string;
  task?: string;
  incognito?: boolean;
};

/** An open task to ask about, with one tab for each of its pages. */
export type TaskToCheck<T extends TabToCheck = TabToCheck> = { task: string; tabs: T[] };

/** Decides when to ask, and about which task. */
export type DailyQuestion = {
  /**
   * The task to ask about now, if any, from those that could be asked about, best first. Notes that
   * it was asked, so only call this when it will be shown.
   */
  next(tasks: readonly string[], now: number): Promise<string | undefined>;
  /** Call once the question is answered or skipped. The next one is a day later at the earliest. */
  close(now: number): Promise<void>;
  isOn(): Promise<boolean>;
  turn(isOn: boolean): Promise<void>;
  /** Deletes the names of tasks it asked about. The question that is open is closed. */
  forgetTasks(): Promise<void>;
};

type QuestionState = {
  isOn: boolean;
  /** When the last question was first shown, or answered. */
  askedAt?: number;
  /** The task of a question that has no answer yet. */
  open?: string;
  /** Tasks asked about before, the latest first. */
  asked: string[];
};

/** Creates the daily question on top of a store. */
export function createDailyQuestion(store: SharedValue): DailyQuestion {
  const load = async () => parseState(await store.get());
  const change = (edit: (state: QuestionState) => QuestionState) =>
    store.inTurn(async () => store.set(edit(await load())));

  return {
    next: (tasks, now) =>
      store.inTurn(async () => {
        const state = await load();
        if (!state.isOn) return undefined;
        const open = tasks.find((task) => isSameTask(task, state.open));
        if (open) return open;
        // A time in the future means the clock was wrong, so it doesn't count.
        const isToday = state.askedAt !== undefined && Math.abs(now - state.askedAt) < DAY_MS;
        if (isToday) return undefined;
        const lastAsked = (task: string) => state.asked.findIndex((each) => isSameTask(each, task));
        const [task] = [
          ...tasks.filter((each) => lastAsked(each) === -1),
          ...tasks
            .filter((each) => lastAsked(each) !== -1)
            .toSorted((a, b) => lastAsked(b) - lastAsked(a)),
        ];
        if (task === undefined) return undefined;
        const others = state.asked.filter((each) => !isSameTask(each, task));
        const asked = [task, ...others].slice(0, MAX_REMEMBERED);
        await store.set({ isOn: true, askedAt: now, open: task, asked });
        return task;
      }),
    close: (now) => change((state) => ({ ...withoutOpen(state), askedAt: now })),
    isOn: async () => (await load()).isOn,
    turn: (isOn) => change((state) => ({ ...state, isOn })),
    forgetTasks: () => change((state) => ({ ...withoutOpen(state), asked: [] })),
  };
}

/**
 * The open tasks worth asking about: two or more pages, of which a model sorted at least one that
 * the user hasn't checked. Those with the most unchecked pages come first.
 */
export function findTasksToCheck<T extends TabToCheck>(
  tabs: readonly T[],
  /** The tasks that models gave to pages. */
  saved: SavedTasks,
  answers: readonly TaskAnswer[],
): TaskToCheck<T>[] {
  const checked = new Set(answers.map(({ url }) => pageKey(url)));
  const byTask = new Map<string, { task: string; pages: Map<string, T> }>();
  for (const tab of tabs) {
    const page = pageKey(tab.url);
    if (!tab.task || tab.incognito || page === undefined) continue;
    const key = tab.task.trim().toLowerCase();
    const entry = byTask.get(key) ?? { task: tab.task, pages: new Map<string, T>() };
    if (!entry.pages.has(page)) entry.pages.set(page, tab);
    byTask.set(key, entry);
  }
  return [...byTask.values()]
    .map(({ task, pages }) => ({
      task,
      tabs: [...pages.values()],
      unchecked: [...pages.keys()].filter((page) => {
        const sorted = saved.get(page);
        return !checked.has(page) && typeof sorted === 'string' && isSameTask(sorted, task);
      }).length,
    }))
    .filter((each) => each.tabs.length > 1 && each.unchecked > 0)
    .toSorted((a, b) => b.unchecked - a.unchecked)
    .map(({ task, tabs: taskTabs }) => ({ task, tabs: taskTabs }));
}

function withoutOpen({ isOn, askedAt, asked }: QuestionState): QuestionState {
  return { isOn, asked, ...(askedAt !== undefined && { askedAt }) };
}

// On until turned off. A damaged setting counts as off, as the user may have turned it off.
function parseState(stored: unknown): QuestionState {
  if (stored === undefined) return { isOn: true, asked: [] };
  const { isOn, askedAt, open, asked }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  return {
    isOn: isOn === true,
    ...(typeof askedAt === 'number' && { askedAt }),
    ...(typeof open === 'string' && { open }),
    asked: Array.isArray(asked)
      ? (asked as unknown[]).filter((each) => typeof each === 'string')
      : [],
  };
}
