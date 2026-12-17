import { describe, expect, it } from 'vitest';
import { createParkList, type OpenPage, type ParkListStore } from '../park-list/park-list';
import { restoreTabs } from '../park-list/restore-tabs';
import { endFocus, type EndFocusApi } from './end-focus';

const NOW = Date.UTC(2026, 9, 6, 12);
const focus = { name: 'Work', startedAt: NOW };
const other = { name: 'Trip', startedAt: NOW + 1 };

function parked(id: number, set: typeof focus) {
  return { url: `https://example.com/${id}`, title: `Page ${id}`, parkedAt: NOW, focus: set };
}

function setUp() {
  let value: unknown = [parked(1, focus), parked(2, focus), parked(3, other)];
  const store: ParkListStore = {
    get: async () => value,
    set: async (tabs) => {
      value = tabs;
    },
    inTurn: (change) => change(),
  };
  const list = createParkList(store);
  const events: string[] = [];
  const openPages: OpenPage[] = [];
  const blocked = new Set<string>();
  const api: EndFocusApi = {
    readOpenPages: async () => openPages,
    holdOff: async () => void events.push('hold off'),
    restore: (urls) =>
      restoreTabs(urls, list, async (url) => {
        if (blocked.has(url)) throw new Error('blocked');
        events.push(url);
      }),
  };
  return { list, events, openPages, blocked, api };
}

async function failToHoldOff(): Promise<void> {
  throw new Error('storage is broken');
}

describe('endFocus', () => {
  it('opens the tabs of that focus only, after telling nudges and Autopilot to hold off', async () => {
    const { list, events, api } = setUp();
    expect(await endFocus(focus.startedAt, list, api)).toEqual({
      opened: 2,
      failed: 0,
      stillListed: 0,
    });
    expect(events).toEqual(['hold off', 'https://example.com/1', 'https://example.com/2']);
    expect(await list.list([])).toEqual([parked(3, other)]);
  });

  it('skips tabs that were restored or removed by hand since', async () => {
    const { list, events, api } = setUp();
    await list.remove('https://example.com/1');
    await endFocus(focus.startedAt, list, api);
    expect(events).toEqual(['hold off', 'https://example.com/2']);
  });

  it('keeps a tab that would not open in the focus, so a second click tries it again', async () => {
    const { list, blocked, api } = setUp();
    blocked.add('https://example.com/1');
    expect(await endFocus(focus.startedAt, list, api)).toMatchObject({ opened: 1, failed: 1 });
    expect(await list.list([])).toEqual([parked(1, focus), parked(3, other)]);

    blocked.clear();
    expect(await endFocus(focus.startedAt, list, api)).toMatchObject({ opened: 1, failed: 0 });
    expect(await list.list([])).toEqual([parked(3, other)]);
  });

  it('lets go of a tab that stayed open, so closing it later does not bring the focus back', async () => {
    const { list, events, openPages, api } = setUp();
    const url = 'https://example.com/1';
    openPages.push({ id: 9, url });
    await list.change((tabs) =>
      tabs.map((tab) => (tab.url === url ? { ...tab, closingTabIds: [9] } : tab)),
    );
    await endFocus(focus.startedAt, list, api);
    expect(events).toEqual(['hold off', 'https://example.com/2']);
    expect((await list.list([])).filter((tab) => tab.focus?.name === 'Work')).toEqual([]);
  });

  it('still brings the tabs back when holding off fails', async () => {
    const { list, api } = setUp();
    expect(await endFocus(focus.startedAt, list, { ...api, holdOff: failToHoldOff })).toMatchObject(
      { opened: 2 },
    );
  });
});
