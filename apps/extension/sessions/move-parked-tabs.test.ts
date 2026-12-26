import { describe, expect, it } from 'vitest';
import { createParkList, type ParkedTab } from '../park-list/park-list';
import type { SharedValue } from '../saved-values/saved-value';
import { moveParkedTabs } from './move-parked-tabs';
import { createSessionList } from './session-list';

const MONDAY = Date.UTC(2026, 11, 14, 9);
const TUESDAY = Date.UTC(2026, 11, 15, 9);

const kyoto: ParkedTab = {
  url: 'https://travel.test/kyoto',
  title: 'Kyoto',
  parkedAt: TUESDAY,
  task: 'Japan',
  starred: true,
};
const rail: ParkedTab = {
  url: 'https://rail.test/pass',
  title: 'Rail pass',
  parkedAt: MONDAY,
  task: 'Japan',
};
const essay: ParkedTab = {
  url: 'https://docs.test/essay',
  title: 'Essay',
  parkedAt: MONDAY,
  focus: { name: 'Write essay', startedAt: MONDAY },
};
const loose: ParkedTab = { url: 'https://news.test/a', title: 'News', parkedAt: MONDAY };
const snoozed: ParkedTab = {
  url: 'https://shop.test/sale',
  title: 'Sale',
  parkedAt: MONDAY,
  task: 'Shopping',
  snoozedUntil: TUESDAY,
};

function fakeValue(initial?: unknown): SharedValue {
  let value = initial;
  return {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  };
}

function setUp(parked: unknown) {
  const parkStore = fakeValue(parked);
  const sessionStore = fakeValue();
  const marker = fakeValue();
  const parkList = createParkList(parkStore);
  const sessions = createSessionList(sessionStore, () => 'new-id');
  const move = () => moveParkedTabs(parkList, sessions, marker);
  return { parkStore, sessionStore, marker, parkList, sessions, move };
}

describe('moveParkedTabs', () => {
  it('turns each task and each focus into a session, and leaves loose and snoozed tabs', async () => {
    const { parkList, sessions, move } = setUp([kyoto, rail, essay, loose, snoozed]);
    await move();

    expect(await sessions.list()).toEqual([
      {
        id: 'moved-topic:Japan',
        name: 'Japan',
        task: 'Japan',
        summary: '',
        createdAt: MONDAY,
        pages: [
          { url: kyoto.url, title: 'Kyoto', starred: true },
          { url: rail.url, title: 'Rail pass' },
        ],
      },
      {
        id: `moved-focus:${MONDAY}`,
        name: 'Write essay',
        summary: '',
        createdAt: MONDAY,
        pages: [{ url: essay.url, title: 'Essay' }],
        focus: { startedAt: MONDAY },
      },
    ]);
    expect(await parkList.list([])).toEqual([loose, snoozed]);
  });

  it('moves a focus tab that was still closing, so the focus can be ended from its session', async () => {
    const closing: ParkedTab = { ...essay, url: 'https://docs.test/notes', closingTabIds: [7] };
    const { parkList, sessions, move } = setUp([essay, closing]);
    await move();
    expect((await sessions.list())[0]?.pages.map(({ url }) => url)).toEqual([
      essay.url,
      closing.url,
    ]);
    expect(await parkList.list([])).toEqual([]);
  });

  it('does nothing the second time, even with new parks that have a task', async () => {
    const { parkList, sessions, move } = setUp([kyoto]);
    await move();
    const newPark: ParkedTab = { ...rail, parkedAt: TUESDAY };
    await parkList.change((tabs) => [newPark, ...tabs]);
    await move();
    expect((await sessions.list()).map(({ pages }) => pages.length)).toEqual([1]);
    expect(await parkList.list([])).toEqual([newPark]);
  });

  it('makes no copies when it stopped half way before', async () => {
    const { sessionStore, sessions, parkList, move } = setUp([kyoto, rail]);
    // As if the sessions were saved last time, but the parked tabs were never removed.
    await sessionStore.set([
      {
        id: 'moved-topic:Japan',
        name: 'Japan',
        task: 'Japan',
        summary: '',
        createdAt: MONDAY,
        pages: [{ url: kyoto.url, title: 'Kyoto', starred: true }],
      },
    ]);
    await move();
    const [japan, ...others] = await sessions.list();
    expect(others).toEqual([]);
    expect(japan?.pages.map(({ url }) => url)).toEqual([kyoto.url, rail.url]);
    expect(await parkList.list([])).toEqual([]);
  });

  it('changes nothing, and fails, when the parked tabs are damaged', async () => {
    const { sessionStore, parkStore, marker, move } = setUp('damaged');
    await expect(move()).rejects.toThrow('damaged');
    expect(await sessionStore.get()).toBeUndefined();
    expect(await parkStore.get()).toBe('damaged');
    expect(await marker.get()).toBeUndefined();
  });
});
