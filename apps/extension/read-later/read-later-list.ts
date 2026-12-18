import type { SavedValue } from '../saved-values/saved-value';

/** A page saved to read later. The URL identifies it. */
export type ReadLaterItem = {
  url: string;
  title: string;
  /** Milliseconds since the epoch. */
  savedAt: number;
};

/** Where the list is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ReadLaterStore = SavedValue;

/** The saved list. Changes return the updated items, newest first. Throws if it is damaged. */
export type ReadLaterList = {
  list(): Promise<ReadLaterItem[]>;
  add(page: { url: string; title: string }, now: number): Promise<ReadLaterItem[]>;
  remove(url: string): Promise<ReadLaterItem[]>;
};

const DAMAGED =
  'Your Read later list is damaged, so nothing was changed. It is still saved on this computer.';

/** Creates a read-later list on top of a store. */
export function createReadLaterList(store: ReadLaterStore): ReadLaterList {
  // Changes run one at a time, so two quick clicks can't overwrite each other.
  let lastChange: Promise<unknown> = Promise.resolve();

  async function list(): Promise<ReadLaterItem[]> {
    return (await readStored(store)).items;
  }

  function change(edit: (items: ReadLaterItem[]) => ReadLaterItem[]): Promise<ReadLaterItem[]> {
    const result = lastChange.then(async () => {
      const { items: before, unreadable } = await readStored(store);
      const after = edit(before);
      if (after.length !== before.length) await store.set([...after, ...unreadable]);
      return after;
    });
    // A failed change must not block the next one. The caller still sees the error.
    lastChange = result.catch(() => undefined);
    return result;
  }

  return {
    list,
    add: ({ url, title }, now) =>
      change((items) =>
        items.some((item) => item.url === url) ? items : [{ url, title, savedAt: now }, ...items],
      ),
    remove: (url) => change((items) => items.filter((item) => item.url !== url)),
  };
}

/** The items that can be read, and those that can't, which are kept so nothing is lost. */
async function readStored(
  store: ReadLaterStore,
): Promise<{ items: ReadLaterItem[]; unreadable: unknown[] }> {
  const stored = await store.get();
  if (stored === undefined) return { items: [], unreadable: [] };
  if (!Array.isArray(stored)) throw new Error(DAMAGED);
  const unreadable: unknown[] = [];
  const byUrl = new Map<string, ReadLaterItem>();
  for (const value of stored as unknown[]) {
    const item = parseItem(value);
    if (!item) unreadable.push(value);
    else if (!byUrl.has(item.url)) byUrl.set(item.url, item);
  }
  return { items: [...byUrl.values()], unreadable };
}

function parseItem(value: unknown): ReadLaterItem | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  if (!('url' in value && 'title' in value && 'savedAt' in value)) return undefined;
  const { url, title, savedAt } = value;
  if (typeof url !== 'string' || !URL.canParse(url)) return undefined;
  if (typeof title !== 'string' || typeof savedAt !== 'number') return undefined;
  return { url, title, savedAt };
}
