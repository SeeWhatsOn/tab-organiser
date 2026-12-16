import { describe, expect, it } from 'vitest';
import { replaceTabId, suggestTabs, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);

function tab(id: number, url: string): TabSnapshot {
  return { id, url, title: 'Big story', lastAccessed: NOW - id, pinned: false, audible: false };
}

const REPLY = JSON.stringify({
  groups: [
    { name: 'News', tabIds: [1, 2], reason: 'Same story' },
    { name: 'Trips', tabIds: [3, 4], reason: 'Same trip' },
  ],
  params: [],
  // Tabs 1 and 2 share a number here, as they are on the same page. So these are tabs 3 and 4.
  readLater: [
    { tabId: 2, reason: 'Long' },
    { tabId: 3, reason: 'Long' },
  ],
});

const suggest = () =>
  suggestTabs({
    tabs: [
      tab(1, 'https://news.example/story'),
      tab(2, 'https://news.example/story?utm_source=x'),
      tab(3, 'https://trips.example/rome'),
      tab(4, 'https://trips.example/oslo'),
    ],
    now: NOW,
    ai: async () => REPLY,
  });

describe('replaceTabId', () => {
  it('points every suggestion about the tab at its new id', async () => {
    const { groups, merges } = replaceTabId(await suggest(), 2, 20);
    expect(groups.map(({ tabIds }) => tabIds)).toEqual([
      [1, 20],
      [3, 4],
    ]);
    expect(merges.map(({ keep, close }) => [keep.tabId, close[0]?.tabId])).toEqual([[1, 20]]);
    const keeperMoved = replaceTabId(await suggest(), 1, 10);
    expect(keeperMoved.merges[0]?.keep.tabId).toBe(10);
    const { readLater } = replaceTabId(await suggest(), 3, 30);
    expect(readLater.map(({ tabId }) => tabId)).toEqual([30, 4]);
  });

  it('returns suggestions about other tabs as they were, so a rejected one stays rejected', async () => {
    const before = await suggest();
    const after = replaceTabId(before, 2, 20);
    expect(after.groups[1]).toBe(before.groups[1]);
    expect(after.readLater[1]).toBe(before.readLater[1]);
    expect(replaceTabId(before, 99, 100).merges[0]).toBe(before.merges[0]);
  });
});
