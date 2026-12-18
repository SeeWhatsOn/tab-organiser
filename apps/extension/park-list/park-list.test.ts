import { describe, expect, it } from 'vitest';
import type { SharedValue } from '../saved-values/saved-value';
import { createParkList } from './park-list';
import { groupParkedTabs } from './group-parked-tabs';

// Local time, because days are shown in the user's time zone.
const NOW = new Date(2026, 9, 6, 12).getTime();
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

const article = { url: 'https://example.com/article', title: 'Article', parkedAt: NOW };
const video = { url: 'https://example.com/video', title: 'Video', parkedAt: NOW };

/** Acts like chrome.storage: copies values, and one lock covers every list on the store. */
function fakeStore(initial?: unknown) {
  let value = initial;
  let last: Promise<unknown> = Promise.resolve();
  const store: SharedValue = {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => {
      const result = last.then(change);
      last = result.catch(() => undefined);
      return result;
    },
  };
  return store;
}

describe('createParkList', () => {
  it('starts empty when nothing is stored', async () => {
    expect(await createParkList(fakeStore()).list([])).toEqual([]);
  });

  it.each([null, 'text', 42, { items: [] }])(
    'refuses to read or change a damaged list (%j), so nothing is saved over it',
    async (stored) => {
      const store = fakeStore(stored);
      const list = createParkList(store);
      await expect(list.list([])).rejects.toThrow('damaged');
      await expect(list.change((tabs) => [article, ...tabs])).rejects.toThrow('damaged');
      expect(await store.get()).toEqual(stored);
    },
  );

  it('keeps entries it cannot read when it saves a change', async () => {
    const damaged = [{ url: video.url, title: 'No date' }, null];
    const store = fakeStore([...damaged, article]);
    await createParkList(store).remove(article.url);
    expect(await store.get()).toEqual(damaged);
  });

  it('drops damaged and repeated tabs and keeps the rest', async () => {
    const stored = [
      null,
      { url: 'not a url', title: 'Bad', parkedAt: NOW },
      { url: video.url, title: 'No date' },
      { ...article, task: 'Work', starred: true, extra: 1 },
      { ...article, title: 'Repeat' },
      { ...video, task: 7, starred: 'yes', closingTabIds: 'x' },
    ];
    expect(await createParkList(fakeStore(stored)).list([])).toEqual([
      { ...article, task: 'Work', starred: true },
      video,
    ]);
  });

  it('still reads tabs parked when tasks were called topics', async () => {
    const list = createParkList(fakeStore([{ ...article, topic: 'Work' }]));
    expect(await list.list([])).toEqual([{ ...article, task: 'Work' }]);
  });

  it('removes one tab and leaves the rest', async () => {
    const list = createParkList(fakeStore([article, video]));
    await list.remove(article.url);
    expect(await list.list([])).toEqual([video]);
  });

  it('stars a tab, and takes the star off again', async () => {
    const list = createParkList(fakeStore([article, video]));
    await list.setStarred(video.url, true);
    expect(await list.list([])).toEqual([article, { ...video, starred: true }]);
    await list.setStarred(video.url, false);
    expect(await list.list([])).toEqual([article, video]);
  });

  it('keeps changes made at once by the popup and the background worker', async () => {
    const store = fakeStore([article, video]);
    await Promise.all([
      createParkList(store).setStarred(article.url, true),
      createParkList(store).remove(video.url),
    ]);
    expect(await createParkList(store).list([])).toEqual([{ ...article, starred: true }]);
  });

  it('reports a failed write and still accepts later changes', async () => {
    const store = fakeStore([article, video]);
    let failNext = true;
    const list = createParkList({
      ...store,
      set: async (tabs) => {
        if (failNext) {
          failNext = false;
          throw new Error('quota exceeded');
        }
        await store.set(tabs);
      },
    });
    await expect(list.remove(article.url)).rejects.toThrow('quota exceeded');
    await list.remove(video.url);
    expect(await list.list([])).toEqual([article]);
  });

  it('leaves out a tab that is still open because closing it never finished', async () => {
    const list = createParkList(fakeStore([{ ...article, closingTabIds: [5] }, video]));
    expect(await list.list([{ id: 5, url: article.url }])).toEqual([video]);
    // Closed since, or the id now belongs to another page after a restart.
    expect(await list.list([])).toHaveLength(2);
    expect(await list.list([{ id: 5, url: video.url }])).toHaveLength(2);
  });
});

describe('a tab that gets a new id when it goes to sleep', () => {
  it('still keeps its entry off the list while it is open', async () => {
    const list = createParkList(fakeStore([{ ...article, closingTabIds: [4, 5] }, video]));
    await list.replaceTabId(5, 50);
    expect(await list.list([{ id: 50, url: article.url }])).toEqual([video]);
    expect(await list.list([{ id: 4, url: article.url }])).toEqual([video]);
  });
});

describe('expiry', () => {
  it('deletes tabs once they have been parked for the chosen days, and says which', async () => {
    const justInTime = { ...video, parkedAt: NOW - 30 * DAY + 1 };
    const expired = { ...article, parkedAt: NOW - 30 * DAY };
    const list = createParkList(fakeStore([justInTime, expired]));
    expect(await list.removeExpired(NOW, 30)).toEqual([expired]);
    expect(await list.list([])).toEqual([justInTime]);
  });

  it('never deletes a starred tab', async () => {
    const old = { ...article, parkedAt: NOW - 400 * DAY, starred: true };
    const list = createParkList(fakeStore([old]));
    expect(await list.removeExpired(NOW, 30)).toEqual([]);
    expect(await list.list([])).toEqual([old]);
  });

  it('counts what a shorter time would delete, without deleting it', async () => {
    const list = createParkList(fakeStore([video, { ...article, parkedAt: NOW - 8 * DAY }]));
    expect(await list.countExpired(NOW, 7)).toBe(1);
    expect(await list.list([])).toHaveLength(2);
  });
});

describe('groupParkedTabs', () => {
  const tabs = [
    { ...article, task: 'Work', parkedAt: NOW - DAY },
    { ...video, parkedAt: NOW - HOUR },
    { url: 'https://docs.test/plan', title: 'Plan', task: 'Work', parkedAt: NOW },
    { url: 'https://docs.test/old', title: 'Old', task: 'Work', parkedAt: NOW - DAY - HOUR },
  ];

  async function grouped(search: string) {
    const parked = await createParkList(fakeStore(tabs)).list([]);
    return groupParkedTabs(parked, search).map(({ task, days }) => ({
      task,
      days: days.map((day) => [
        new Date(day.startsAt).getDate(),
        day.tabs.map(({ title }) => title),
      ]),
    }));
  }

  it('groups by task, then by day, newest first, with no task last', async () => {
    expect(await grouped('')).toEqual([
      {
        task: 'Work',
        days: [
          [6, ['Plan']],
          [5, ['Article', 'Old']],
        ],
      },
      { task: undefined, days: [[6, ['Video']]] },
    ]);
  });

  it.each([
    ['a title in any case', 'VIDEO', ['Video']],
    ['part of an address', 'docs.test', ['Plan', 'Old']],
    ['a task', 'work', ['Plan', 'Article', 'Old']],
    ['words in any order, across fields', 'plan  work', ['Plan']],
    ['nothing', 'missing', []],
  ])('finds tabs by %s', async (_name, search, titles) => {
    const parked = await createParkList(fakeStore(tabs)).list([]);
    const found = groupParkedTabs(parked, search).flatMap(({ days }) =>
      days.flatMap((day) => day.tabs.map(({ title }) => title)),
    );
    expect(found).toEqual(titles);
  });
});

describe('snoozed tabs and tabs set aside for a focus', () => {
  const snoozed = { ...article, snoozedUntil: NOW + 90 * DAY };
  const setAside = { ...video, focus: { name: 'Work', startedAt: NOW } };

  it('keeps the return time and the focus through a change to another tab', async () => {
    const other = { url: 'https://example.com/other', title: 'Other', parkedAt: NOW };
    const list = createParkList(fakeStore([snoozed, setAside, other]));
    await list.remove(other.url);
    expect(await list.list([])).toEqual([snoozed, setAside]);
  });

  it('never deletes them, however old they are', async () => {
    const list = createParkList(fakeStore([snoozed, setAside]));
    expect(await list.countExpired(NOW + 400 * DAY, 30)).toBe(0);
    expect(await list.removeExpired(NOW + 400 * DAY, 30)).toEqual([]);
    expect(await list.list([])).toEqual([snoozed, setAside]);
  });

  it('brings a tab with a damaged return time back at once, rather than never', async () => {
    const list = createParkList(fakeStore([{ ...article, snoozedUntil: null }]));
    expect(await list.list([])).toEqual([{ ...article, snoozedUntil: 0 }]);
  });

  it.each([7, {}, { name: 'Work' }, { name: 3, startedAt: NOW }])(
    'keeps the tab but drops a damaged focus: %j',
    async (focus) => {
      const list = createParkList(fakeStore([{ ...article, focus }]));
      expect(await list.list([])).toEqual([article]);
    },
  );

  it('shows each focus together, even with the same name, and snoozed tabs on their own', () => {
    const later = { name: 'Work', startedAt: NOW + HOUR };
    const tabs = [
      snoozed,
      { ...setAside, task: 'Trip' },
      { ...article, url: 'https://example.com/2', focus: later, parkedAt: NOW + HOUR },
      { ...article, url: 'https://example.com/3', task: 'Trip' },
    ];
    const shown = groupParkedTabs(tabs, '').map(({ focus, isSnoozed, task, days }) => ({
      name: focus ?? (isSnoozed ? 'snoozed' : task),
      count: days.flatMap((day) => day.tabs).length,
    }));
    expect(shown).toEqual([
      { name: later, count: 1 },
      { name: 'snoozed', count: 1 },
      { name: setAside.focus, count: 1 },
      { name: 'Trip', count: 1 },
    ]);
  });

  it('finds tabs by the name of their focus', () => {
    expect(groupParkedTabs([snoozed, setAside], 'work')).toHaveLength(1);
  });
});
