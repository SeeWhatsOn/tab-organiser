import { describe, expect, it } from 'vitest';
import { pageKey, type SavedTasks } from '@tab-organiser/suggestions';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createSavedTasks } from './saved-tasks';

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
  return { store, tasks: createSavedTasks(store) };
}

const FOUND: SavedTasks = new Map<string, string | { timesSent: number }>([
  [key(RAMEN), 'Noodles'],
  [key(NEWS), { timesSent: 2 }],
]);

describe('createSavedTasks', () => {
  it('starts empty', async () => {
    expect(await setUp().tasks.load(NOW)).toEqual(new Map());
  });

  it('keeps tasks after a restart, including pages that no task fits', async () => {
    const { store, tasks } = setUp();
    await tasks.save(FOUND, [RAMEN, NEWS], NOW);
    expect(await createSavedTasks(store).load(NOW)).toEqual(FOUND);
  });

  it('forgets a page 30 days after it was last open', async () => {
    const { tasks } = setUp();
    await tasks.save(FOUND, [RAMEN, NEWS], NOW);
    await tasks.save(new Map(), [RAMEN], NOW + 20 * DAY);
    expect(await tasks.load(NOW + 30 * DAY)).toEqual(new Map([[key(RAMEN), 'Noodles']]));
    expect(await tasks.load(NOW + 50 * DAY)).toEqual(new Map());
  });

  it('keeps 2,000 pages at most, and drops those unseen for longest', async () => {
    const { tasks } = setUp();
    await tasks.save(FOUND, [RAMEN, NEWS], NOW);
    const urls = Array.from({ length: 1999 }, (_, i) => `https://many.test/${i}`);
    await tasks.save(new Map([[key(RAMEN), 'Noodles']]), [RAMEN], NOW + 1);
    await tasks.save(new Map(urls.map((url) => [key(url), 'Many'])), urls, NOW + 2);
    const loaded = await tasks.load(NOW + 2);
    expect(loaded.size).toBe(2000);
    expect(loaded.has(key(RAMEN))).toBe(true);
    expect(loaded.has(key(NEWS))).toBe(false);
  });

  it('still reads pages saved when tasks were called topics', async () => {
    const { tasks } = setUp([
      { page: key(RAMEN), topic: 'Noodles', lastSeenAt: NOW },
      { page: key(NEWS), topic: null, timesSent: 2, lastSeenAt: NOW },
    ]);
    expect(await tasks.load(NOW)).toEqual(FOUND);
  });

  it('counts a page saved before sends were counted as sent once', async () => {
    const { tasks } = setUp([{ page: key(NEWS), task: null, lastSeenAt: NOW }]);
    expect(await tasks.load(NOW)).toEqual(new Map([[key(NEWS), { timesSent: 1 }]]));
  });

  it('deletes everything when cleared', async () => {
    const { store, tasks } = setUp();
    await tasks.save(FOUND, [RAMEN], NOW);
    await tasks.clear();
    expect(await tasks.load(NOW)).toEqual(new Map());
    expect(await store.get()).toEqual([]);
  });

  it.each([
    ['text', 'text'],
    ['a future time', [{ page: key(RAMEN), task: 'Noodles', lastSeenAt: NOW + 2 * DAY }]],
    ['a task that is not text', [{ page: key(RAMEN), task: 7, lastSeenAt: NOW }]],
    ['an empty task', [{ page: key(RAMEN), task: '', lastSeenAt: NOW }]],
    ['a bad count', [{ page: key(NEWS), task: null, timesSent: 'x', lastSeenAt: NOW }]],
    ['no page', [{ task: 'Noodles', lastSeenAt: NOW }]],
  ])('skips damaged data: %s', async (_, stored) => {
    expect(await setUp(stored).tasks.load(NOW)).toEqual(new Map());
  });
});
