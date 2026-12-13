/** A page saved to read later. The URL identifies it. */
export type ReadLaterItem = {
  url: string;
  title: string;
  /** Milliseconds since the epoch. */
  savedAt: number;
};

/** Where the list is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ReadLaterStore = {
  get(): Promise<unknown>;
  set(items: ReadLaterItem[]): Promise<void>;
};

/** The saved list. Changes return the updated items, newest first. */
export type ReadLaterList = {
  list(): Promise<ReadLaterItem[]>;
  add(page: { url: string; title: string }, now: number): Promise<ReadLaterItem[]>;
  remove(url: string): Promise<ReadLaterItem[]>;
};

/** Creates a read-later list on top of a store. */
export function createReadLaterList(store: ReadLaterStore): ReadLaterList {
  // Changes run one at a time, so two quick clicks can't overwrite each other.
  let lastChange: Promise<unknown> = Promise.resolve();

  async function list(): Promise<ReadLaterItem[]> {
    return parseItems(await store.get());
  }

  function change(edit: (items: ReadLaterItem[]) => ReadLaterItem[]): Promise<ReadLaterItem[]> {
    const result = lastChange.then(async () => {
      const before = await list();
      const after = edit(before);
      if (after.length !== before.length) await store.set(after);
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

function parseItems(stored: unknown): ReadLaterItem[] {
  if (!Array.isArray(stored)) return [];
  const byUrl = new Map<string, ReadLaterItem>();
  for (const value of stored as unknown[]) {
    const item = parseItem(value);
    if (item && !byUrl.has(item.url)) byUrl.set(item.url, item);
  }
  return [...byUrl.values()];
}

function parseItem(value: unknown): ReadLaterItem | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  if (!('url' in value && 'title' in value && 'savedAt' in value)) return undefined;
  const { url, title, savedAt } = value;
  if (typeof url !== 'string' || !URL.canParse(url)) return undefined;
  if (typeof title !== 'string' || typeof savedAt !== 'number') return undefined;
  return { url, title, savedAt };
}
