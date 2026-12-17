import { pageKey, type SavedTopics } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

const DAY_MS = 24 * 60 * 60_000;
const KEEP_UNSEEN_MS = 30 * DAY_MS;
const MAX_PAGES = 2000;

/** A null topic means none fitted the page. Older entries have no count, and were sent once. */
type SavedTopic = { page: string; topic: string | null; timesSent?: number; lastSeenAt: number };

/** The topic of each page that has been sorted, so a page with a topic is never sent to a model again. */
export type TopicMemory = {
  load(now: number): Promise<SavedTopics>;
  /** Adds new results, and notes that the pages at `openUrls` are still in use. */
  save(found: SavedTopics, openUrls: string[], now: number): Promise<void>;
  clear(): Promise<void>;
};

/** Creates the saved topics on top of a store. Damaged entries are skipped. */
export function createSavedTopics(store: SharedValue): TopicMemory {
  const loadEntries = async (now: number) =>
    readEntries(await store.get()).filter(
      // A time in the future means damage, or that the clock has changed.
      ({ lastSeenAt }) => now - lastSeenAt < KEEP_UNSEEN_MS && lastSeenAt - now < DAY_MS,
    );

  return {
    async load(now) {
      const entries = await loadEntries(now);
      return new Map(
        entries.map(({ page, topic, timesSent = 1 }) => [page, topic ?? { timesSent }]),
      );
    },
    async save(found, openUrls, now) {
      await store.inTurn(async () => {
        const entries = new Map((await loadEntries(now)).map((entry) => [entry.page, entry]));
        for (const url of openUrls) {
          const entry = entries.get(pageKey(url) ?? '');
          if (entry) entries.set(entry.page, { ...entry, lastSeenAt: now });
        }
        for (const [page, topic] of found) {
          const result = typeof topic === 'string' ? { topic } : { topic: null, ...topic };
          entries.set(page, { page, ...result, lastSeenAt: now });
        }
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
  const { page, topic, timesSent, lastSeenAt }: Record<string, unknown> = { ...value };
  return (
    typeof page === 'string' &&
    (topic === null || (typeof topic === 'string' && topic !== '')) &&
    (timesSent === undefined || (Number.isInteger(timesSent) && Number(timesSent) > 0)) &&
    typeof lastSeenAt === 'number' &&
    Number.isFinite(lastSeenAt)
  );
}
