import { describe, expect, it } from 'vitest';
import { createParkList, type ParkListStore } from './park-list';
import { parkTabs, type LiveTabDetails, type ParkingApi } from './park-tabs';
import { restoreTabs } from './restore-tabs';

const NOW = Date.UTC(2026, 9, 6, 12);
const LATER = NOW + 60_000;

function tab(id: number, change: Partial<LiveTabDetails> = {}): LiveTabDetails {
  return {
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    pinned: false,
    audible: false,
    active: false,
    isInView: false,
    incognito: false,
    ...change,
  };
}

function parked(id: number, parkedAt = NOW) {
  return { url: `https://example.com/${id}`, title: `Page ${id}`, parkedAt };
}

function setUp(tabs: Record<number, LiveTabDetails>, stored?: unknown) {
  const open = new Map(Object.entries(tabs).map(([id, each]) => [Number(id), each]));
  const backedUp: string[] = [];
  let value = stored;
  const store: ParkListStore = {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  };
  const api: ParkingApi = {
    loadProtectedSites: async () => ['mail.test'],
    readTab: async (id) => {
      const found = open.get(id);
      if (!found) throw new Error('No tab with that id');
      return found;
    },
    removeTab: async (id) => {
      open.delete(id);
      return 'closed';
    },
    backUp: async (pages) => {
      backedUp.push(...pages.map(({ url }) => url));
    },
    noteClosing: async () => undefined,
  };
  return {
    api,
    store,
    open,
    backedUp,
    list: createParkList(store),
    openIds: () => [...open.keys()],
    openTabs: () => [...open].map(([id, { url }]) => ({ id, url })),
  };
}

const failsWith = (message: string) => async () => {
  throw new Error(message);
};
const asksToLeave = async () => 'waiting' as const;

const none = { parked: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0 };

describe('parkTabs', () => {
  it('notes only the tabs it is about to close, while they are still open', async () => {
    const { api, list, open, openIds } = setUp({ 1: tab(1), 2: tab(2, { pinned: true }) });
    const noted: unknown[] = [];
    api.noteClosing = async (tabIds) => {
      noted.push({ tabIds, openIds: openIds() });
    };
    await parkTabs([1, 2], list, api, { now: NOW });
    expect(noted).toEqual([{ tabIds: [1], openIds: [1, 2] }]);
    expect([...open.keys()]).toEqual([2]);
  });

  it('still parks when the note fails', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1) });
    api.noteClosing = failsWith('Storage is full');
    const { counts } = await parkTabs([1], list, api, { now: NOW });
    expect(counts).toEqual({ ...none, parked: 1 });
    expect(openIds()).toEqual([]);
  });

  it('saves a selection, then closes it', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1), 2: tab(2), 3: tab(3) });
    const result = await parkTabs([1, 2], list, api, { now: NOW });
    expect(result).toEqual({
      counts: { ...none, parked: 2 },
      parkedUrls: ['https://example.com/1', 'https://example.com/2'],
    });
    expect(await list.list([])).toEqual([parked(1), parked(2)]);
    expect(openIds()).toEqual([3]);
  });

  it('has saved the tab by the time it closes', async () => {
    const { api, list, store } = setUp({ 1: tab(1) });
    let savedAtClose: unknown;
    const removeTab = async () => {
      savedAtClose = await store.get();
      return 'closed' as const;
    };
    await parkTabs([1], list, { ...api, removeTab }, { now: NOW });
    expect(savedAtClose).toMatchObject([parked(1)]);
  });

  it('closes the tab in view last, as that can close the popup', async () => {
    const { api, list } = setUp({ 1: tab(1, { active: true }), 2: tab(2), 3: tab(3) });
    const closed: number[] = [];
    const removeTab = async (id: number) => {
      closed.push(id);
      return 'closed' as const;
    };
    await parkTabs([1, 2, 3], list, { ...api, removeTab }, { now: NOW });
    expect(closed).toEqual([2, 3, 1]);
  });

  it('closes nothing when saving fails', async () => {
    const { api, store, openIds } = setUp({ 1: tab(1) });
    const set = failsWith('quota exceeded');
    const list = createParkList({ ...store, set });
    await expect(parkTabs([1], list, api, { now: NOW })).rejects.toThrow('quota exceeded');
    expect(openIds()).toEqual([1]);
  });

  it('saves and closes nothing when the protected sites cannot be read', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1) });
    const loadProtectedSites = failsWith('storage is broken');
    await expect(parkTabs([1], list, { ...api, loadProtectedSites }, { now: NOW })).rejects.toThrow(
      'storage is broken',
    );
    expect(await list.list([])).toEqual([]);
    expect(openIds()).toEqual([1]);
  });

  it.each([
    ['pinned', { pinned: true }],
    ['playing audio', { audible: true }],
    ['on a protected site', { url: 'https://mail.test/inbox' }],
  ])('leaves a tab that is %s alone', async (_name, change) => {
    const { api, list, openIds, backedUp } = setUp({ 1: tab(1, change), 2: tab(2) });
    const { counts } = await parkTabs([1, 2], list, api, { now: NOW });
    expect(counts).toEqual({ ...none, parked: 1, protected: 1 });
    expect(await list.list([])).toEqual([parked(2)]);
    expect(openIds()).toEqual([1]);
    expect(backedUp).toEqual(['https://example.com/2']);
  });

  it.each([
    ['a Chrome page', { url: 'chrome://settings/' }],
    ['a local file', { url: 'file:///tmp/a.pdf' }],
    ['an incognito tab', { incognito: true }],
  ])('refuses %s, which could not be saved and reopened safely', async (_name, change) => {
    const { api, list, openIds } = setUp({ 1: tab(1, change) });
    const { counts } = await parkTabs([1], list, api, { now: NOW });
    expect(counts).toEqual({ ...none, unsupported: 1 });
    expect(await list.list([])).toEqual([]);
    expect(openIds()).toEqual([1]);
  });

  it.each([
    ['protected', { pinned: true }],
    ['failed', { url: 'https://example.com/elsewhere' }],
    ['failed', { pendingUrl: 'https://example.com/elsewhere' }],
  ] as const)(
    'does not list a tab as parked when it is %s by the time it would close',
    async (outcome, change) => {
      const { api, list, store, open, openIds } = setUp({ 1: tab(1), 2: tab(2) });
      const changing = createParkList({
        ...store,
        set: async (tabs) => {
          await store.set(tabs);
          open.set(1, tab(1, change));
        },
      });
      const { counts, parkedUrls } = await parkTabs([1, 2], changing, api, { now: NOW });
      expect(counts).toEqual({ ...none, parked: 1, [outcome]: 1 });
      expect(parkedUrls).toEqual(['https://example.com/2']);
      expect(await list.list([])).toEqual([parked(2)]);
      expect(openIds()).toEqual([1]);
    },
  );

  it('puts back the earlier entry when parking the same page again fails', async () => {
    const earlier = { ...parked(1), topic: 'Work', starred: true };
    const { api, list } = setUp({ 1: tab(1) }, [earlier]);
    const removeTab = failsWith('Tabs cannot be edited right now');
    const { counts } = await parkTabs([1], list, { ...api, removeTab }, { now: LATER });
    expect(counts).toEqual({ ...none, failed: 1 });
    expect(await list.list([])).toEqual([earlier]);
  });

  it('lists a tab that asks "Leave site?" only once it has closed', async () => {
    const { api, list, openTabs } = setUp({ 1: tab(1) });
    const { counts } = await parkTabs([1], list, { ...api, removeTab: asksToLeave }, { now: NOW });
    expect(counts).toEqual({ ...none, waiting: 1 });
    expect(await list.list(openTabs())).toEqual([]);
    expect(await list.list([])).toMatchObject([parked(1)]);
  });

  it('starts the 30 days again when a page is parked again, and keeps its star', async () => {
    const { api, list } = setUp({ 1: tab(1) }, [
      parked(2),
      { ...parked(1), topic: 'Work', starred: true },
    ]);
    await parkTabs([1], list, api, { now: LATER });
    expect(await list.list([])).toEqual([
      { ...parked(1, LATER), topic: 'Work', starred: true },
      parked(2),
    ]);
  });

  it('saves one entry for two tabs on the same page', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1), 2: tab(1) });
    const { counts } = await parkTabs([1, 2], list, api, { now: NOW });
    expect(counts).toEqual({ ...none, parked: 2 });
    expect(await list.list([])).toEqual([parked(1)]);
    expect(openIds()).toEqual([]);
  });

  it('remembers the topic a tab was in', async () => {
    const { api, list } = setUp({ 1: tab(1, { topic: 'Holiday' }) });
    await parkTabs([1], list, api, { now: NOW });
    expect(await list.list([])).toEqual([{ ...parked(1), topic: 'Holiday' }]);
  });

  it('saves the page a tab is still loading', async () => {
    const { api, list } = setUp({ 1: tab(1, { url: '', pendingUrl: 'https://example.com/1' }) });
    await parkTabs([1], list, api, { now: NOW });
    expect(await list.list([])).toEqual([parked(1)]);
  });

  it('can leave the tab in view alone, for parking nobody clicked', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1, { isInView: true }), 2: tab(2) });
    const { counts } = await parkTabs([1, 2], list, api, { now: NOW, keepActive: true });
    expect(counts).toEqual({ ...none, parked: 1, protected: 1 });
    expect(openIds()).toEqual([1]);
  });

  it('leaves a tab alone that came into view by the time it would close', async () => {
    const { api, list, open, openIds } = setUp({ 1: tab(1), 2: tab(2) });
    const noteClosing = async () => void open.set(1, tab(1, { isInView: true }));
    await parkTabs([1, 2], list, { ...api, noteClosing }, { now: NOW, keepActive: true });
    expect(await list.list([])).toEqual([parked(2)]);
    expect(openIds()).toEqual([1]);
  });

  it.each([
    ['was used', { lastAccessed: NOW + 1 }],
    ['has no known last use', { lastAccessed: undefined }],
  ])('can leave a tab alone that %s by the time it would close', async (_name, change) => {
    const old = { lastAccessed: NOW - 1 };
    const { api, list, open, openIds } = setUp({ 1: tab(1, old), 2: tab(2, old) });
    const noteClosing = async () => void open.set(1, tab(1, change));
    const options = { now: NOW, unusedSince: NOW };
    const { counts } = await parkTabs([1, 2], list, { ...api, noteClosing }, options);
    expect(counts).toEqual({ ...none, parked: 1, protected: 1 });
    expect(await list.list([])).toEqual([parked(2)]);
    expect(openIds()).toEqual([1]);
  });

  it('counts a tab that has already gone as failed', async () => {
    const { api, list } = setUp({ 1: tab(1) });
    const { counts } = await parkTabs([1, 9], list, api, { now: NOW });
    expect(counts).toEqual({ ...none, parked: 1, failed: 1 });
  });

  it('still parks when the bookmark copy fails, and says so', async () => {
    const { api, list, openIds } = setUp({ 1: tab(1) });
    const backUp = failsWith('bookmarks are read-only');
    const result = await parkTabs([1], list, { ...api, backUp }, { now: NOW });
    expect(result.backUpError).toBe('bookmarks are read-only');
    expect(result.counts).toEqual({ ...none, parked: 1 });
    expect(openIds()).toEqual([]);
  });
});

describe('parkTabs for a snooze or a focus', () => {
  const until = NOW + 2 * 60 * 60_000;
  const focus = { name: 'Work', startedAt: NOW };

  it('has saved the return time by the time a snoozed tab closes', async () => {
    const { api, list, store, openIds } = setUp({ 1: tab(1) });
    let savedAtClose: unknown;
    const removeTab = async (id: number) => {
      savedAtClose = await store.get();
      return api.removeTab(id);
    };
    await parkTabs([1], list, { ...api, removeTab }, { now: NOW, snoozedUntil: until });
    expect(savedAtClose).toMatchObject([{ ...parked(1), snoozedUntil: until }]);
    expect(await list.list([])).toEqual([{ ...parked(1), snoozedUntil: until }]);
    expect(openIds()).toEqual([]);
  });

  it('saves every tab of a focus under its name, and keeps the topic each was in', async () => {
    const { api, list } = setUp({ 1: tab(1, { topic: 'Trip' }), 2: tab(2) });
    await parkTabs([1, 2], list, api, { now: NOW, focus });
    expect(await list.list([])).toEqual([
      { ...parked(1), topic: 'Trip', focus },
      { ...parked(2), focus },
    ]);
  });

  it('keeps the return time and the focus when the page is parked again', async () => {
    const { api, list } = setUp({ 1: tab(1) }, [{ ...parked(1), focus, snoozedUntil: until }]);
    await parkTabs([1], list, api, { now: LATER });
    expect(await list.list([])).toEqual([{ ...parked(1, LATER), focus, snoozedUntil: until }]);
  });

  it('takes a page out of its focus when it is snoozed, so it stays away until then', async () => {
    const { api, list } = setUp({ 1: tab(1) }, [{ ...parked(1), focus }]);
    await parkTabs([1], list, api, { now: LATER, snoozedUntil: until });
    expect(await list.list([])).toEqual([{ ...parked(1, LATER), snoozedUntil: until }]);
  });
});

describe('restoreTabs', () => {
  const stored = [parked(1), parked(2), parked(3)];
  const urls = ['https://example.com/1', 'https://example.com/2'];

  it('opens several tabs and takes them off the list', async () => {
    const { list } = setUp({}, stored);
    const opened: string[] = [];
    const result = await restoreTabs(urls, list, async (url) => {
      opened.push(url);
    });
    expect(result).toEqual({ opened: 2, failed: 0, stillListed: 0 });
    expect(opened).toEqual(urls);
    expect(await list.list([])).toEqual([parked(3)]);
  });

  it('keeps a tab that would not open, and carries on with the rest', async () => {
    const { list } = setUp({}, stored);
    const result = await restoreTabs(urls, list, async (url) => {
      if (url.endsWith('/1')) throw new Error('blocked');
    });
    expect(result).toEqual({ opened: 1, failed: 1, stillListed: 0 });
    expect(await list.list([])).toEqual([parked(1), parked(3)]);
  });

  it('keeps a tab on the list until it is open', async () => {
    const { list } = setUp({}, [parked(1)]);
    let listedWhileOpening: unknown;
    await restoreTabs(['https://example.com/1'], list, async () => {
      listedWhileOpening = await list.list([]);
    });
    expect(listedWhileOpening).toEqual([parked(1)]);
  });

  it('does not open a tab that is no longer on the list', async () => {
    const { list } = setUp({}, stored);
    await list.remove('https://example.com/1');
    const result = await restoreTabs(urls, list, async () => undefined);
    expect(result).toEqual({ opened: 1, failed: 0, stillListed: 0 });
  });

  it('says when a tab opened but could not be taken off the list', async () => {
    const { store } = setUp({}, stored);
    const list = createParkList({
      ...store,
      set: async () => {
        throw new Error('quota exceeded');
      },
    });
    const result = await restoreTabs(urls, list, async () => undefined);
    expect(result).toEqual({ opened: 2, failed: 0, stillListed: 2 });
  });
});
