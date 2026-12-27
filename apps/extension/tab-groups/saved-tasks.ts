import { isSameTask, pageKey, type SavedTasks } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

const DAY_MS = 24 * 60 * 60_000;
const KEEP_UNSEEN_MS = 30 * DAY_MS;
const MAX_PAGES = 2000;

/** A null task means none fitted the page. Older entries have no count, and were sent once. */
type SavedTask = { page: string; task: string | null; timesSent?: number; lastSeenAt: number };

/** The task of each page that has been sorted, so a page with a task is never sent to a model again. */
export type TaskMemory = {
  load(now: number): Promise<SavedTasks>;
  /** Adds new results, and notes that the pages at `openUrls` are still in use. */
  save(found: SavedTasks, openUrls: string[], now: number): Promise<void>;
  /** Gives every page of a task its new name. Without one, the pages are sorted again. */
  renameTask(name: string, newName: string | undefined, now: number): Promise<void>;
  clear(): Promise<void>;
};

/** Creates the saved tasks on top of a store. Damaged entries are skipped. */
export function createSavedTasks(store: SharedValue): TaskMemory {
  const loadEntries = async (now: number) =>
    readEntries(await store.get()).filter(
      // A time in the future means damage, or that the clock has changed.
      ({ lastSeenAt }) => now - lastSeenAt < KEEP_UNSEEN_MS && lastSeenAt - now < DAY_MS,
    );

  return {
    async load(now) {
      const entries = await loadEntries(now);
      return new Map(entries.map(({ page, task, timesSent = 1 }) => [page, task ?? { timesSent }]));
    },
    async save(found, openUrls, now) {
      await store.inTurn(async () => {
        const entries = new Map((await loadEntries(now)).map((entry) => [entry.page, entry]));
        for (const url of openUrls) {
          const entry = entries.get(pageKey(url) ?? '');
          if (entry) entries.set(entry.page, { ...entry, lastSeenAt: now });
        }
        for (const [page, task] of found) {
          const result = typeof task === 'string' ? { task } : { task: null, ...task };
          entries.set(page, { page, ...result, lastSeenAt: now });
        }
        const newestFirst = [...entries.values()].toSorted((a, b) => b.lastSeenAt - a.lastSeenAt);
        await store.set(newestFirst.slice(0, MAX_PAGES));
      });
    },
    async renameTask(name, newName, now) {
      await store.inTurn(async () => {
        const entries = await loadEntries(now);
        await store.set(
          entries.flatMap((entry) => {
            if (!isSameTask(entry.task ?? '', name)) return entry;
            return newName === undefined ? [] : { ...entry, task: newName };
          }),
        );
      });
    },
    async clear() {
      await store.inTurn(() => store.set([]));
    },
  };
}

function readEntries(stored: unknown): SavedTask[] {
  return Array.isArray(stored) ? (stored as unknown[]).map(withTask).filter(isSavedTask) : [];
}

/** Tasks were saved as topics before, so an older entry has its task under that name. */
function withTask(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || !('topic' in value)) return value;
  const { topic, ...rest } = value;
  return { task: topic, ...rest };
}

function isSavedTask(value: unknown): value is SavedTask {
  if (typeof value !== 'object' || value === null) return false;
  const { page, task, timesSent, lastSeenAt }: Record<string, unknown> = { ...value };
  return (
    typeof page === 'string' &&
    (task === null || (typeof task === 'string' && task !== '')) &&
    (timesSent === undefined || (Number.isInteger(timesSent) && Number(timesSent) > 0)) &&
    typeof lastSeenAt === 'number' &&
    Number.isFinite(lastSeenAt)
  );
}
