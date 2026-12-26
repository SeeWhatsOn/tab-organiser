import { describe, expect, it } from 'vitest';
import type { LiveTabDetails, ParkingApi } from '../park-list/park-tabs';
import type { SharedValue } from '../saved-values/saved-value';
import { reopenSession, reopenTogether, type ReopenApi } from './reopen-session';
import { saveSession } from './save-session';
import { createSessionList, type Session } from './session-list';

const NOW = Date.UTC(2026, 11, 17, 12);

function tab(id: number, change: Partial<LiveTabDetails> = {}): LiveTabDetails {
  return {
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    pinned: false,
    audible: false,
    active: false,
    isInView: false,
    incognito: false,
    windowId: 10,
    index: id,
    ...change,
  };
}

function setUp(tabs: Record<number, LiveTabDetails>) {
  const open = new Map(Object.entries(tabs).map(([id, each]) => [Number(id), each]));
  const backedUp: string[] = [];
  const noted: number[] = [];
  let value: unknown;
  const store: SharedValue = {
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
    noteClosing: async (ids) => {
      noted.push(...ids);
    },
  };
  let next = 0;
  const sessions = createSessionList(store, () => `session-${++next}`);
  return { api, sessions, openIds: () => [...open.keys()], backedUp, noted };
}

describe('saveSession', () => {
  it('saves the tabs as a session, then closes them', async () => {
    const { api, sessions, openIds, backedUp, noted } = setUp({ 1: tab(1), 2: tab(2) });
    const { session, counts } = await saveSession([1, 2], ' Japan trip ', sessions, api, NOW);
    expect(session?.name).toBe('Japan trip');
    expect(session?.pages.map(({ url }) => url)).toEqual([
      'https://example.com/1',
      'https://example.com/2',
    ]);
    expect(await sessions.list()).toEqual([session]);
    expect(openIds()).toEqual([]);
    expect(counts).toMatchObject({ closed: 2, protected: 0 });
    expect(backedUp).toHaveLength(2);
    expect(noted).toEqual([1, 2]);
  });

  it('leaves out and keeps open pinned, playing, protected and incognito tabs', async () => {
    const { api, sessions, openIds } = setUp({
      1: tab(1),
      2: tab(2, { pinned: true }),
      3: tab(3, { audible: true }),
      4: tab(4, { url: 'https://mail.test/inbox' }),
      5: tab(5, { incognito: true }),
    });
    const { session, counts } = await saveSession([1, 2, 3, 4, 5], 'Mixed', sessions, api, NOW);
    expect(session?.pages.map(({ url }) => url)).toEqual(['https://example.com/1']);
    expect(openIds()).toEqual([2, 3, 4, 5]);
    expect(counts).toMatchObject({ closed: 1, protected: 3, unsupported: 1 });
  });

  it('keeps each page’s window order, position and tab group', async () => {
    const { api, sessions } = setUp({
      1: tab(1, { windowId: 20, index: 3 }),
      2: tab(2, { windowId: 10, index: 0, group: { title: 'Japan', color: 'blue' } }),
      3: tab(3, { windowId: 20, index: 1 }),
    });
    const { session } = await saveSession([1, 2, 3], 'Trip', sessions, api, NOW);
    expect(session?.pages).toEqual([
      { url: 'https://example.com/1', title: 'Page 1', place: { window: 0, index: 3 } },
      {
        url: 'https://example.com/2',
        title: 'Page 2',
        place: { window: 1, index: 0 },
        group: { title: 'Japan', color: 'blue' },
      },
      { url: 'https://example.com/3', title: 'Page 3', place: { window: 0, index: 1 } },
    ]);
  });

  it('starts a focus: keeps the tabs in view open and out, and marks the session', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1), 2: tab(2, { isInView: true }) });
    const { session } = await saveSession([1, 2], 'Write essay', sessions, api, NOW, {
      keepActive: true,
      focus: { startedAt: NOW },
    });
    expect(session?.pages.map(({ url }) => url)).toEqual(['https://example.com/1']);
    expect(session?.focus).toEqual({ startedAt: NOW });
    expect(openIds()).toEqual([2]);
  });

  it('takes a page out of the session again if its tab stayed open at the last check', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1), 2: tab(2) });
    // Tab 2 starts playing audio between the first read and closing.
    let reads = 0;
    const read = api.readTab;
    api.readTab = async (id) => {
      const found = await read(id);
      if (id === 2 && ++reads > 1) return { ...found, audible: true };
      return found;
    };
    const { session, counts } = await saveSession([1, 2], 'Trip', sessions, api, NOW);
    expect(counts).toMatchObject({ closed: 1, protected: 1 });
    expect(openIds()).toEqual([2]);
    expect(session?.pages.map(({ url }) => url)).toEqual(['https://example.com/1']);
    expect((await sessions.list())[0]?.pages.map(({ url }) => url)).toEqual([
      'https://example.com/1',
    ]);
  });

  it('removes the session again if none of its tabs closed', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1) });
    api.removeTab = async () => {
      throw new Error('Tab is being dragged');
    };
    const { session } = await saveSession([1], 'Trip', sessions, api, NOW);
    expect(session).toBeUndefined();
    expect(await sessions.list()).toEqual([]);
    expect(openIds()).toEqual([1]);
  });

  it('saves nothing and closes nothing when no tab can be saved', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1, { pinned: true }) });
    const { session } = await saveSession([1], 'Pinned', sessions, api, NOW);
    expect(session).toBeUndefined();
    expect(await sessions.list()).toEqual([]);
    expect(openIds()).toEqual([1]);
  });

  it('closes nothing if the session cannot be saved', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1) });
    sessions.add = async () => {
      throw new Error('Storage is full');
    };
    await expect(saveSession([1], 'Trip', sessions, api, NOW)).rejects.toThrow('Storage is full');
    expect(openIds()).toEqual([1]);
  });

  it('refuses an empty name before touching any tab', async () => {
    const { api, sessions, openIds } = setUp({ 1: tab(1) });
    await expect(saveSession([1], ' ', sessions, api, NOW)).rejects.toThrow(
      'Give the session a name.',
    );
    expect(openIds()).toEqual([1]);
  });
});

const urls = (session: Session | undefined) => session?.pages.map(({ url }) => url);
const page = (id: number) => `https://example.com/${id}`;

describe('saveSession for a whole group', () => {
  const GROUP = { title: 'Japan', color: 'blue' };
  const inGroup = (id: number, change: Partial<LiveTabDetails> = {}) =>
    tab(id, { group: GROUP, lastAccessed: NOW - 1000, ...change });
  const WHOLE = { whole: true, task: 'Japan' } as const;

  it('links the session to its task, and asks for a summary', async () => {
    const { api, sessions } = setUp({ 1: inGroup(1), 2: inGroup(2) });
    const { saved } = await saveSession([1, 2], 'Japan', sessions, api, NOW, WHOLE);
    expect(saved.map(({ url }) => url)).toEqual([page(1), page(2)]);
    expect((await sessions.list())[0]).toMatchObject({
      name: 'Japan',
      task: 'Japan',
      savedAt: NOW,
      summaryTriesLeft: 3,
    });
  });

  it.each([
    ['pinned', { pinned: true }],
    ['playing', { audible: true }],
    ['on a protected site', { url: 'https://mail.test/inbox' }],
    ['a page that cannot open again', { url: 'chrome://settings/' }],
    ['in view', { isInView: true }],
    ['used since', { lastAccessed: NOW }],
  ])('saves and closes nothing when one tab is %s', async (_name, change) => {
    const { api, sessions, openIds } = setUp({ 1: inGroup(1), 2: inGroup(2, change) });
    const { session } = await saveSession([1, 2], 'Japan', sessions, api, NOW, {
      ...WHOLE,
      keepActive: true,
      unusedSince: NOW - 500,
    });
    expect(session).toBeUndefined();
    expect(await sessions.list()).toEqual([]);
    expect(openIds()).toEqual([1, 2]);
  });

  it('adds to the session of the same task, and keeps its new name and its other pages', async () => {
    const { api, sessions, backedUp } = setUp({ 1: inGroup(1), 2: inGroup(2), 3: inGroup(3) });
    await saveSession([1, 2], 'Japan', sessions, api, NOW, WHOLE);
    await sessions.rename('session-1', 'Trip in May');
    await saveSession([3], 'japan', sessions, api, NOW + 1000, { whole: true, task: 'japan' });
    const all = await sessions.list();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 'session-1', name: 'Trip in May', savedAt: NOW + 1000 });
    expect(urls(all[0])?.toSorted()).toEqual([page(1), page(2), page(3)]);
    expect(backedUp).toEqual([page(1), page(2), page(3)]);
  });

  it('never adds to a session that only shares the name, such as a focus', async () => {
    const { api, sessions } = setUp({ 1: inGroup(1) });
    await sessions.add({ name: 'Japan', pages: [{ url: page(9), title: 'Other work' }] }, NOW - 1);
    await saveSession([1], 'Japan', sessions, api, NOW, WHOLE);
    expect(await sessions.list()).toHaveLength(2);
  });

  it('puts the earlier session back if no tab closed', async () => {
    const { api, sessions } = setUp({ 1: inGroup(1), 2: inGroup(2) });
    await saveSession([1], 'Japan', sessions, api, NOW, WHOLE);
    const before = await sessions.list();
    api.removeTab = async () => {
      throw new Error('Tab is being dragged');
    };
    const { session } = await saveSession([2], 'Japan', sessions, api, NOW + 1000, WHOLE);
    expect(session).toBeUndefined();
    expect(await sessions.list()).toEqual(before);
  });

  it('keeps a page the session already had when its tab stays open', async () => {
    const { api, sessions, openIds } = setUp({ 1: inGroup(1) });
    await saveSession([1], 'Japan', sessions, api, NOW, WHOLE);
    const again = setUp({ 1: inGroup(1), 2: inGroup(2) });
    const remove = again.api.removeTab;
    again.api.removeTab = async (id) => {
      if (id === 1) throw new Error('Tab is being dragged');
      return remove(id);
    };
    const { saved } = await saveSession([1, 2], 'Japan', sessions, again.api, NOW + 1000, WHOLE);
    expect(saved.map(({ url }) => url)).toEqual([page(2)]);
    expect(urls((await sessions.list())[0])?.toSorted()).toEqual([page(1), page(2)]);
    expect(openIds()).toEqual([]);
  });

  it('gives a group without a name the name it is saved under, so it is found again', async () => {
    const { api, sessions } = setUp({ 1: inGroup(1, { group: { title: '', color: 'red' } }) });
    await saveSession([1], 'Page 1', sessions, api, NOW, {
      whole: true,
      task: 'Page 1',
      needsTitle: true,
    });
    const [session] = await sessions.list();
    expect(session?.needsTitle).toBe(true);
    expect(session?.pages[0]?.group).toEqual({ title: 'Page 1', color: 'red' });
  });
});

const trip: Session = {
  id: 'trip',
  name: 'Japan trip',
  summary: '',
  createdAt: NOW,
  pages: [
    {
      url: 'https://example.com/b',
      title: 'B',
      place: { window: 0, index: 2 },
      group: { title: 'Japan', color: 'blue' },
    },
    { url: 'https://example.com/c', title: 'C', place: { window: 1, index: 0 } },
    {
      url: 'https://example.com/a',
      title: 'A',
      place: { window: 0, index: 1 },
      group: { title: 'Japan', color: 'blue' },
    },
  ],
};

function fakeReopen(failing: string[] = []) {
  const calls: string[] = [];
  let nextId = 100;
  const api: ReopenApi = {
    async openWindow() {
      calls.push('window');
      return nextId++;
    },
    async openTab(url, windowId) {
      if (failing.includes(url)) throw new Error('Cannot open');
      calls.push(`open ${url} in ${windowId}`);
      return nextId++;
    },
    async group(tabIds, windowId, { title, color }) {
      calls.push(`group ${tabIds.join(',')} in ${windowId} as ${title} ${color}`);
    },
  };
  return { api, calls };
}

describe('reopenSession', () => {
  it('opens each saved window in its own new window, pages in order, with their groups', async () => {
    const { api, calls } = fakeReopen();
    const counts = await reopenSession(trip, undefined, api);
    expect(calls).toEqual([
      'window',
      'open https://example.com/a in 100',
      'open https://example.com/b in 100',
      'group 101,102 in 100 as Japan blue',
      'window',
      'open https://example.com/c in 103',
    ]);
    expect(counts).toEqual({ opened: 3, failed: 0 });
  });

  it('opens one page alone', async () => {
    const { api, calls } = fakeReopen();
    await reopenSession(trip, 'https://example.com/c', api);
    expect(calls).toEqual(['open https://example.com/c in undefined']);
  });

  it('counts pages that will not open and carries on', async () => {
    const { api } = fakeReopen(['https://example.com/a']);
    expect(await reopenSession(trip, undefined, api)).toEqual({ opened: 2, failed: 1 });
  });
});

describe('reopenTogether', () => {
  const pages = trip.pages.slice(0, 2);
  const group = { title: 'Japan', color: 'blue' };

  it('opens pages in one window as one group', async () => {
    const { api, calls } = fakeReopen();
    const opened = await reopenTogether(pages, group, 7, api);
    expect(calls).toEqual([
      'open https://example.com/b in 7',
      'open https://example.com/c in 7',
      'group 100,101 in 7 as Japan blue',
    ]);
    expect(opened).toEqual(['https://example.com/b', 'https://example.com/c']);
  });

  it('opens a window if there is none, and leaves out pages that will not open', async () => {
    const { api, calls } = fakeReopen(['https://example.com/b']);
    const opened = await reopenTogether(pages, group, undefined, api);
    expect(calls[0]).toBe('window');
    expect(opened).toEqual(['https://example.com/c']);
  });
});
