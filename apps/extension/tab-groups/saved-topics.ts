import { pageKey, type SavedTopics } from '@tab-organiser/suggestions';
import type { SavedValue } from '../tab-budget/saved-value';

const DAY_MS = 24 * 60 * 60_000;
const KEEP_UNSEEN_MS = 30 * DAY_MS;
const MAX_PAGES = 2000;

/** Null means no topic fitted the page. */
type SavedTopic = { page: string; topic: string | null; lastSeenAt: number };

/** Where topics are kept. `inTurn` stops two pages from overwriting each other's changes. */
export type TopicStore = SavedValue & {
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** The topic of each page that has been sorted, so it is never sent to a model again. */
export type TopicMemory = {
  load(now: number): Promise<SavedTopics>;
  /** Adds new results, and notes that the pages at `openUrls` are still in use. */
  save(found: SavedTopics, openUrls: string[], now: number): Promise<void>;
  clear(): Promise<void>;
};

/** Creates the saved topics on top of a store. Damaged entries are skipped. */
export function createSavedTopics(store: TopicStore): TopicMemory {
  const loadEntries = async (now: number) =>
    readEntries(await store.get()).filter(
      // A time in the future means damage, or that the clock has changed.
      ({ lastSeenAt }) => now - lastSeenAt < KEEP_UNSEEN_MS && lastSeenAt - now < DAY_MS,
    );

  return {
    async load(now) {
      return new Map((await loadEntries(now)).map(({ page, topic }) => [page, topic]));
    },
    async save(found, openUrls, now) {
      await store.inTurn(async () => {
        const entries = new Map((await loadEntries(now)).map((entry) => [entry.page, entry]));
        for (const url of openUrls) {
          const entry = entries.get(pageKey(url) ?? '');
          if (entry) entries.set(entry.page, { ...entry, lastSeenAt: now });
        }
        for (const [page, topic] of found) entries.set(page, { page, topic, lastSeenAt: now });
        const newestFirst = [...entries.values()].toSorted((a, b) => b.lastSeenAt - a.lastSeenAt);
        await store.set(newestFirst.slice(0, MAX_PAGES));
      });
    },
    async clear() {
      await store.inTurn(() => store.set([]));
    },
  };
}

function readEntries(stored: unknown): SavedTopic[] {
  return Array.isArray(stored) ? (stored as unknown[]).filter(isSavedTopic) : [];
}

function isSavedTopic(value: unknown): value is SavedTopic {
  if (typeof value !== 'object' || value === null) return false;
  const { page, topic, lastSeenAt }: Record<string, unknown> = { ...value };
  return (
    typeof page === 'string' &&
    (topic === null || (typeof topic === 'string' && topic !== '')) &&
    typeof lastSeenAt === 'number' &&
    Number.isFinite(lastSeenAt)
  );
}
