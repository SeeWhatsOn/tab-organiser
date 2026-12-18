import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import { createReadLaterList } from './read-later-list';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const LATER = NOW + 60_000;

const article = { url: 'https://example.com/article', title: 'Article' };
const video = { url: 'https://example.com/video', title: 'Video' };

function fakeStore(initial?: unknown) {
  let value = initial;
  let writes = 0;
  const store: SavedValue = {
    get: async () => value,
    set: async (next) => {
      // Copy through JSON, as chrome.storage does.
      value = JSON.parse(JSON.stringify(next));
      writes += 1;
    },
  };
  return { store, writeCount: () => writes };
}

describe('createReadLaterList', () => {
  it('starts empty when nothing is stored', async () => {
    const list = createReadLaterList(fakeStore().store);
    expect(await list.list()).toEqual([]);
  });

  it('adds items, newest first, and returns the updated list', async () => {
    const list = createReadLaterList(fakeStore().store);
    await list.add(article, NOW);
    const updated = await list.add(video, LATER);
    expect(updated).toEqual([
      { ...video, savedAt: LATER },
      { ...article, savedAt: NOW },
    ]);
    expect(await list.list()).toEqual(updated);
  });

  it('keeps items for a new list over the same store', async () => {
    const { store } = fakeStore();
    await createReadLaterList(store).add(article, NOW);
    expect(await createReadLaterList(store).list()).toEqual([{ ...article, savedAt: NOW }]);
  });

  it('keeps the first save when the same URL is added again', async () => {
    const { store, writeCount } = fakeStore();
    const list = createReadLaterList(store);
    await list.add(article, NOW);
    const updated = await list.add({ ...article, title: 'New title' }, LATER);
    expect(updated).toEqual([{ ...article, savedAt: NOW }]);
    expect(writeCount()).toBe(1);
  });

  it('removes an item by URL and leaves the rest', async () => {
    const list = createReadLaterList(fakeStore().store);
    await list.add(article, NOW);
    await list.add(video, NOW);
    expect(await list.remove(article.url)).toEqual([{ ...video, savedAt: NOW }]);
    expect(await list.list()).toEqual([{ ...video, savedAt: NOW }]);
  });

  it('does nothing when removing a URL that is not saved', async () => {
    const list = createReadLaterList(fakeStore().store);
    await list.add(article, NOW);
    expect(await list.remove(video.url)).toEqual([{ ...article, savedAt: NOW }]);
  });

  it('keeps every item when changes overlap', async () => {
    const list = createReadLaterList(fakeStore().store);
    await Promise.all([list.add(article, NOW), list.add(video, NOW), list.add(article, NOW)]);
    expect((await list.list()).map((item) => item.url)).toEqual([video.url, article.url]);
  });

  it('reports a failed write and still accepts later changes', async () => {
    const { store } = fakeStore();
    let failNext = true;
    const list = createReadLaterList({
      get: store.get,
      set: async (items) => {
        if (failNext) {
          failNext = false;
          throw new Error('quota exceeded');
        }
        await store.set(items);
      },
    });
    await expect(list.add(article, NOW)).rejects.toThrow('quota exceeded');
    expect(await list.add(video, NOW)).toEqual([{ ...video, savedAt: NOW }]);
  });

  it.each([null, 'text', 42, { items: [] }])(
    'fails on a damaged list, %j, and never saves over it',
    async (stored) => {
      const { store, writeCount } = fakeStore(stored);
      const list = createReadLaterList(store);
      await expect(list.list()).rejects.toThrow('damaged');
      await expect(list.add(article, NOW)).rejects.toThrow('damaged');
      await expect(list.remove(article.url)).rejects.toThrow('damaged');
      expect(writeCount()).toBe(0);
      expect(await store.get()).toEqual(stored);
    },
  );

  it('keeps items it cannot read when the list changes', async () => {
    const damaged = { url: video.url, title: 'No date' };
    const { store } = fakeStore([damaged, { ...article, savedAt: NOW }]);
    const list = createReadLaterList(store);
    expect(await list.add(video, LATER)).toEqual([
      { ...video, savedAt: LATER },
      { ...article, savedAt: NOW },
    ]);
    expect(await store.get()).toContainEqual(damaged);
    expect(await list.remove(article.url)).toEqual([{ ...video, savedAt: LATER }]);
    expect(await store.get()).toContainEqual(damaged);
  });

  it('lists only valid stored items, each once', async () => {
    const valid = { ...article, savedAt: NOW };
    const stored = [
      null,
      'text',
      { url: video.url, title: 'No date' },
      { url: 7, title: 'Bad URL type', savedAt: NOW },
      { url: 'not a url', title: 'Bad URL', savedAt: NOW },
      { url: video.url, title: 7, savedAt: NOW },
      { url: video.url, title: 'Bad date', savedAt: 'today' },
      { ...valid, extra: 'ignored' },
      { ...valid, title: 'Repeat' },
    ];
    expect(await createReadLaterList(fakeStore(stored).store).list()).toEqual([valid]);
  });
});
