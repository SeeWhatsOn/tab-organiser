import { describe, expect, it } from 'vitest';
import { pageKey, type SavedTopics } from '@tab-organiser/suggestions';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createSavedTopics } from './saved-topics';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const DAY = 24 * 60 * 60_000;
const RAMEN = 'https://food.test/ramen';
const NEWS = 'https://news.test/today';

function key(url: string): string {
  return pageKey(url) ?? '';
}

function setUp(initial?: unknown) {
  const store = {
    ...fakeSavedValue(initial),
    inTurn: async <T>(change: () => Promise<T>) => change(),
  };
  return { store, topics: createSavedTopics(store) };
}

const FOUND: SavedTopics = new Map<string, string | { timesSent: number }>([
  [key(RAMEN), 'Noodles'],
  [key(NEWS), { timesSent: 2 }],
]);

describe('createSavedTopics', () => {
  it('starts empty', async () => {
    expect(await setUp().topics.load(NOW)).toEqual(new Map());
  });

  it('keeps topics after a restart, including pages that no topic fits', async () => {
    const { store, topics } = setUp();
    await topics.save(FOUND, [RAMEN, NEWS], NOW);
    expect(await createSavedTopics(store).load(NOW)).toEqual(FOUND);
  });

  it('forgets a page 30 days after it was last open', async () => {
    const { topics } = setUp();
    await topics.save(FOUND, [RAMEN, NEWS], NOW);
    await topics.save(new Map(), [RAMEN], NOW + 20 * DAY);
    expect(await topics.load(NOW + 30 * DAY)).toEqual(new Map([[key(RAMEN), 'Noodles']]));
    expect(await topics.load(NOW + 50 * DAY)).toEqual(new Map());
  });

  it('keeps 2,000 pages at most, and drops those unseen for longest', async () => {
    const { topics } = setUp();
    await topics.save(FOUND, [RAMEN, NEWS], NOW);
    const urls = Array.from({ length: 1999 }, (_, i) => `https://many.test/${i}`);
    await topics.save(new Map([[key(RAMEN), 'Noodles']]), [RAMEN], NOW + 1);
    await topics.save(new Map(urls.map((url) => [key(url), 'Many'])), urls, NOW + 2);
    const loaded = await topics.load(NOW + 2);
    expect(loaded.size).toBe(2000);
    expect(loaded.has(key(RAMEN))).toBe(true);
    expect(loaded.has(key(NEWS))).toBe(false);
  });

  it('counts a page saved before sends were counted as sent once', async () => {
    const { topics } = setUp([{ page: key(NEWS), topic: null, lastSeenAt: NOW }]);
    expect(await topics.load(NOW)).toEqual(new Map([[key(NEWS), { timesSent: 1 }]]));
  });

  it('deletes everything when cleared', async () => {
    const { store, topics } = setUp();
    await topics.save(FOUND, [RAMEN], NOW);
    await topics.clear();
    expect(await topics.load(NOW)).toEqual(new Map());
    expect(await store.get()).toEqual([]);
  });

  it.each([
    ['text', 'text'],
    ['a future time', [{ page: key(RAMEN), topic: 'Noodles', lastSeenAt: NOW + 2 * DAY }]],
    ['a topic that is not text', [{ page: key(RAMEN), topic: 7, lastSeenAt: NOW }]],
    ['an empty topic', [{ page: key(RAMEN), topic: '', lastSeenAt: NOW }]],
    ['a bad count', [{ page: key(NEWS), topic: null, timesSent: 'x', lastSeenAt: NOW }]],
    ['no page', [{ topic: 'Noodles', lastSeenAt: NOW }]],
  ])('skips damaged data: %s', async (_, stored) => {
    expect(await setUp(stored).topics.load(NOW)).toEqual(new Map());
  });
});
