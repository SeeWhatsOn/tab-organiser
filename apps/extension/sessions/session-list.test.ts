import { describe, expect, it } from 'vitest';
import type { SharedValue } from '../saved-values/saved-value';
import { createSessionList, type SessionPage } from './session-list';

const NOW = Date.UTC(2026, 11, 17, 12);
const kyoto: SessionPage = { url: 'https://travel.test/kyoto', title: 'Kyoto temples' };
const ramen: SessionPage = { url: 'https://food.test/ramen', title: 'Ramen recipe' };

/** Acts like chrome.storage: copies values, and changes run one at a time. */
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

function counter() {
  let next = 0;
  return () => `session-${++next}`;
}

describe('createSessionList', () => {
  it('starts empty when nothing is stored', async () => {
    expect(await createSessionList(fakeStore(), counter()).list()).toEqual([]);
  });

  it('saves a session with its own id, an empty summary, and its pages', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    const saved = await sessions.add({ name: 'Japan trip', pages: [kyoto, ramen] }, NOW);
    expect(saved).toEqual({
      id: 'session-1',
      name: 'Japan trip',
      summary: '',
      createdAt: NOW,
      pages: [kyoto, ramen],
    });
    expect(await sessions.list()).toEqual([saved]);
  });

  it('keeps the same page in two sessions, once in each', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    await sessions.add({ name: 'Japan trip', pages: [kyoto, kyoto] }, NOW);
    await sessions.add({ name: 'Temples', pages: [kyoto] }, NOW + 1);
    const [temples, trip] = await sessions.list();
    expect(temples?.pages).toEqual([kyoto]);
    expect(trip?.pages).toEqual([kyoto]);
  });

  it('lists the newest session first', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    await sessions.add({ name: 'Older', pages: [kyoto] }, NOW);
    await sessions.add({ name: 'Newer', pages: [ramen] }, NOW + 1);
    expect((await sessions.list()).map(({ name }) => name)).toEqual(['Newer', 'Older']);
  });

  it('keeps where each page was: window order, position and tab group', async () => {
    const placed: SessionPage = {
      ...kyoto,
      place: { window: 1, index: 4 },
      group: { title: 'Japan', color: 'blue' },
    };
    const sessions = createSessionList(fakeStore(), counter());
    await sessions.add({ name: 'Japan trip', pages: [placed] }, NOW);
    expect((await sessions.list())[0]?.pages).toEqual([placed]);
  });

  it('renames and deletes a session', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    const { id } = await sessions.add({ name: 'Japan trip', pages: [kyoto] }, NOW);
    await sessions.add({ name: 'Dinner', pages: [ramen] }, NOW);
    await sessions.rename(id, '  Kyoto in April ');
    expect((await sessions.list()).map(({ name }) => name)).toEqual(['Kyoto in April', 'Dinner']);
    await sessions.remove(id);
    expect((await sessions.list()).map(({ name }) => name)).toEqual(['Dinner']);
  });

  it('refuses an empty name', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    const { id } = await sessions.add({ name: 'Japan trip', pages: [kyoto] }, NOW);
    await expect(sessions.rename(id, '  ')).rejects.toThrow('Give the session a name.');
  });

  it.each([null, 'text', 42, { items: [] }])(
    'refuses to read or change damaged sessions (%j), so nothing is saved over them',
    async (stored) => {
      const store = fakeStore(stored);
      const sessions = createSessionList(store, counter());
      await expect(sessions.list()).rejects.toThrow('Your sessions are damaged');
      await expect(sessions.add({ name: 'New', pages: [kyoto] }, NOW)).rejects.toThrow('damaged');
      expect(await store.get()).toEqual(stored);
    },
  );

  it('keeps sessions and pages it cannot read when it saves a change', async () => {
    const unreadable = [{ id: 'old', name: 'No pages' }, null];
    const badPages = [{ url: 'not a url', title: 'Bad' }, null];
    const store = fakeStore([
      ...unreadable,
      {
        id: 'mixed',
        name: 'Mixed',
        summary: 'Notes',
        createdAt: NOW,
        pages: [kyoto, ...badPages],
      },
    ]);
    const sessions = createSessionList(store, counter());
    expect(await sessions.list()).toEqual([
      { id: 'mixed', name: 'Mixed', summary: 'Notes', createdAt: NOW, pages: [kyoto] },
    ]);
    await sessions.rename('mixed', 'Renamed');
    expect(await store.get()).toEqual([
      ...unreadable,
      {
        id: 'mixed',
        name: 'Renamed',
        summary: 'Notes',
        createdAt: NOW,
        pages: [kyoto, ...badPages],
      },
    ]);
    await sessions.remove('mixed');
    expect(await store.get()).toEqual(unreadable);
  });
});

describe('saving a group without a name', () => {
  const repo: SessionPage = { url: 'https://git.test/one', title: 'GitHub' };
  const other: SessionPage = { url: 'https://git.test/two', title: 'GitHub' };
  const unnamed = { task: 'GitHub', name: 'GitHub', needsTitle: true };

  it('makes a session of its own when only the title of its first page is the same', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    await sessions.saveTask({ ...unnamed, pages: [repo] }, NOW);
    await sessions.saveTask({ ...unnamed, pages: [other] }, NOW + 1);
    expect((await sessions.list()).map(({ pages }) => pages)).toEqual([[other], [repo]]);
  });

  it('updates the session it shares a page with, once it has been opened again', async () => {
    const sessions = createSessionList(fakeStore(), counter());
    await sessions.saveTask({ ...unnamed, pages: [repo] }, NOW);
    await sessions.saveTask({ ...unnamed, pages: [other] }, NOW + 1);
    const again = { task: 'GitHub', name: 'GitHub', pages: [other, ramen] };
    await sessions.saveTask(again, NOW + 2);
    expect((await sessions.list()).map(({ pages }) => pages)).toEqual([[other, ramen], [repo]]);
  });
});
