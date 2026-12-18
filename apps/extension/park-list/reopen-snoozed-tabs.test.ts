import { describe, expect, it } from 'vitest';
import type { SharedValue } from '../saved-values/saved-value';
import { createParkList, type ParkedTab } from './park-list';
import { nextReopenAt, reopenSnoozedTabs, type ReopenApi } from './reopen-snoozed-tabs';
import { restoreTabs } from './restore-tabs';

const NOW = Date.UTC(2026, 9, 6, 12);
const MINUTE = 60_000;
const RETRY_AT = NOW + 5 * MINUTE;

function snoozed(id: number, snoozedUntil: number): ParkedTab {
  return {
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    parkedAt: NOW - 60 * MINUTE,
    snoozedUntil,
  };
}

const plain = { url: 'https://example.com/plain', title: 'Plain', parkedAt: NOW };

function setUp(stored: ParkedTab[]) {
  let value: unknown = stored;
  const openUrls: string[] = [];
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
  const list = createParkList(store);
  const chrome = {
    windowId: 7 as number | undefined,
    openTab: async (url: string) => {
      openUrls.push(url);
    },
  };
  const api: ReopenApi = {
    findWindow: async () => chrome.windowId,
    // Ids from 101, so they differ from those of tabs that were parked.
    readOpenPages: async () => openUrls.map((url, index) => ({ id: 101 + index, url })),
    restore: (urls) => restoreTabs(urls, list, (url) => chrome.openTab(url)),
  };
  return { list, store, chrome, api, openUrls };
}

describe('reopenSnoozedTabs', () => {
  it('opens every tab that is due and leaves the rest', async () => {
    const later = snoozed(3, NOW + 1);
    const { list, api, openUrls } = setUp([snoozed(1, NOW), snoozed(2, NOW - 9e9), later, plain]);
    await reopenSnoozedTabs(list, api, NOW);
    expect(openUrls).toEqual(['https://example.com/1', 'https://example.com/2']);
    expect(await list.list([])).toEqual([later, plain]);
  });

  it('keeps a tab that would not open, and tries again later', async () => {
    const { list, api, chrome, openUrls } = setUp([snoozed(1, NOW), snoozed(2, NOW)]);
    const { openTab } = chrome;
    chrome.openTab = async (url) => {
      if (url.endsWith('/1')) throw new Error('blocked');
      await openTab(url);
    };
    await reopenSnoozedTabs(list, api, NOW);
    expect(await list.list([])).toEqual([snoozed(1, RETRY_AT)]);

    chrome.openTab = openTab;
    await reopenSnoozedTabs(list, api, RETRY_AT);
    expect(openUrls).toEqual(['https://example.com/2', 'https://example.com/1']);
    expect(await list.list([])).toEqual([]);
  });

  it('changes nothing while no window is open', async () => {
    const { list, api, chrome, openUrls } = setUp([snoozed(1, NOW)]);
    chrome.windowId = undefined;
    await reopenSnoozedTabs(list, api, NOW);
    expect(openUrls).toEqual([]);
    expect(await list.list([])).toEqual([snoozed(1, NOW)]);
  });

  it('opens a tab once when it is woken twice at the same moment', async () => {
    const { list, api, openUrls } = setUp([snoozed(1, NOW)]);
    await Promise.all([reopenSnoozedTabs(list, api, NOW), reopenSnoozedTabs(list, api, NOW)]);
    expect(openUrls).toEqual(['https://example.com/1']);
  });

  it('does not open it again if it was stopped before taking it off the list', async () => {
    const { list, api, openUrls } = setUp([snoozed(1, NOW)]);
    const stopped = { ...api, restore: async (urls: string[]) => void openUrls.push(...urls) };
    await reopenSnoozedTabs(list, stopped, NOW);
    expect(await list.list([])).toHaveLength(1);
    await reopenSnoozedTabs(list, api, RETRY_AT);
    expect(openUrls).toEqual(['https://example.com/1']);
    expect(await list.list([])).toEqual([]);
  });

  // Parking closes a tab that asks "Leave site?" only after the user answers.
  it('keeps a page whose tab is about to close, and opens it once that has closed', async () => {
    const closing = { ...snoozed(1, NOW), closingTabIds: [5] };
    const { list, api, openUrls } = setUp([closing]);
    const readOpenPages = async () => [{ id: 5, url: closing.url }];
    await reopenSnoozedTabs(list, { ...api, readOpenPages }, NOW);
    expect(openUrls).toEqual([]);
    expect(await list.list([])).toEqual([{ ...closing, snoozedUntil: RETRY_AT }]);

    await reopenSnoozedTabs(list, api, RETRY_AT);
    expect(openUrls).toEqual([closing.url]);
    expect(await list.list([])).toEqual([]);
  });

  it('opens nothing if the list cannot be saved, so it cannot open over and over', async () => {
    const { store, api, openUrls } = setUp([snoozed(1, NOW)]);
    const list = createParkList({
      ...store,
      set: async () => {
        throw new Error('quota exceeded');
      },
    });
    await expect(reopenSnoozedTabs(list, api, NOW)).rejects.toThrow('quota exceeded');
    expect(openUrls).toEqual([]);
  });
});

describe('nextReopenAt', () => {
  it('is when the first snoozed tab is due', () => {
    expect(nextReopenAt([plain, snoozed(1, NOW + 9), snoozed(2, NOW + 5)], NOW)).toBe(NOW + 5);
  });

  it('is undefined when nothing is snoozed', () => {
    expect(nextReopenAt([plain], NOW)).toBeUndefined();
  });

  it('waits before trying a tab that is still overdue, such as with no window open', () => {
    expect(nextReopenAt([snoozed(1, NOW - 1)], NOW)).toBe(RETRY_AT);
  });

  it('does not let an overdue tab hold up one that is due sooner than the retry', () => {
    expect(nextReopenAt([snoozed(1, NOW - 1), snoozed(2, NOW + 5)], NOW)).toBe(NOW + 5);
  });
});
