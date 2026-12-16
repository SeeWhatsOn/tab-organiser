import { describe, expect, it } from 'vitest';
import { suggestTabs, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const DAY = 24 * 60 * 60_000;
const STALE_AFTER = 7 * DAY;

function tab(overrides: Partial<TabSnapshot> & { id: number }): TabSnapshot {
  return {
    url: `https://example.com/${overrides.id}`,
    title: `Tab ${overrides.id}`,
    lastAccessed: NOW,
    pinned: false,
    audible: false,
    ...overrides,
  };
}

async function run(tabs: TabSnapshot[]) {
  return (await suggestTabs({ tabs, now: NOW, staleAfterMs: STALE_AFTER })).close;
}

describe('suggestTabs: stale tabs', () => {
  it('suggests closing a tab not accessed within the threshold, with a reason', async () => {
    const suggestions = await run([tab({ id: 1, lastAccessed: NOW - 10 * DAY })]);
    expect(suggestions).toEqual([
      { tabId: 1, title: 'Tab 1', reason: expect.stringContaining('10 days') },
    ]);
  });
});

describe('suggestTabs: without an ai function', () => {
  it('returns rule-based suggestions only, and says the AI was off', async () => {
    const result = await suggestTabs({
      tabs: [tab({ id: 1, lastAccessed: NOW - 10 * DAY }), tab({ id: 2 })],
      now: NOW,
    });
    expect(result).toEqual({
      close: [expect.objectContaining({ tabId: 1 })],
      groups: [],
      merges: [],
      readLater: [],
      ai: { state: 'off' },
    });
  });

  it('uses the given stale threshold', async () => {
    const tabs = [tab({ id: 1, lastAccessed: NOW - 3 * DAY })];
    expect((await suggestTabs({ tabs, now: NOW })).close).toEqual([]);
    expect((await suggestTabs({ tabs, now: NOW, staleAfterMs: 2 * DAY })).close).toHaveLength(1);
  });
});

describe('suggestTabs: tabs that are safe', () => {
  it('suggests a tab at exactly the threshold', async () => {
    expect(await run([tab({ id: 1, lastAccessed: NOW - STALE_AFTER })])).toHaveLength(1);
  });

  it('does not suggest a tab one millisecond inside the threshold', async () => {
    expect(await run([tab({ id: 1, lastAccessed: NOW - STALE_AFTER + 1 })])).toEqual([]);
  });

  it('does not suggest a recently used tab', async () => {
    expect(await run([tab({ id: 1, lastAccessed: NOW - 2 * DAY })])).toEqual([]);
  });

  it('does not suggest a tab with no lastAccessed time', async () => {
    expect(await run([tab({ id: 1, lastAccessed: undefined })])).toEqual([]);
  });

  it('never suggests a stale pinned tab', async () => {
    expect(await run([tab({ id: 1, lastAccessed: NOW - 30 * DAY, pinned: true })])).toEqual([]);
  });

  it('never suggests a stale tab that is playing audio', async () => {
    expect(await run([tab({ id: 1, lastAccessed: NOW - 30 * DAY, audible: true })])).toEqual([]);
  });
});

describe('suggestTabs: protected sites', () => {
  it('never suggests closing a tab on a site the user listed', async () => {
    const { close } = await suggestTabs({
      tabs: [
        tab({ id: 1, url: 'https://mail.test/', lastAccessed: NOW - 30 * DAY }),
        tab({ id: 2, url: 'https://mail.test/' }),
        tab({ id: 3, lastAccessed: NOW - 30 * DAY }),
      ],
      now: NOW,
      protectedSites: ['mail.test'],
    });
    expect(close.map((s) => s.tabId)).toEqual([3]);
  });
});

describe('suggestTabs: duplicate tabs', () => {
  const url = 'https://example.com/same';

  it('keeps the most recently used copy and suggests closing the others', async () => {
    const suggestions = await run([
      tab({ id: 1, url, lastAccessed: NOW - 3 * DAY }),
      tab({ id: 2, url, lastAccessed: NOW - 1 * DAY }),
      tab({ id: 3, url, lastAccessed: NOW - 2 * DAY }),
    ]);
    expect(suggestions).toEqual([
      expect.objectContaining({
        tabId: 1,
        reason: expect.stringContaining('Duplicate of "Tab 2"'),
      }),
      expect.objectContaining({
        tabId: 3,
        reason: expect.stringContaining('Duplicate of "Tab 2"'),
      }),
    ]);
  });

  it('keeps a pinned copy even when an unpinned copy is newer', async () => {
    const suggestions = await run([
      tab({ id: 1, url, lastAccessed: NOW - 5 * DAY, pinned: true }),
      tab({ id: 2, url, lastAccessed: NOW - 1 * DAY }),
    ]);
    expect(suggestions).toEqual([
      expect.objectContaining({
        tabId: 2,
        reason: expect.stringContaining('Duplicate of "Tab 1"'),
      }),
    ]);
  });

  it('never suggests closing a pinned duplicate', async () => {
    const suggestions = await run([
      tab({ id: 1, url, pinned: true }),
      tab({ id: 2, url, pinned: true }),
    ]);
    expect(suggestions).toEqual([]);
  });

  it('suggests a tab once when it is both stale and a duplicate', async () => {
    const suggestions = await run([
      tab({ id: 1, url, lastAccessed: NOW }),
      tab({ id: 2, url, lastAccessed: NOW - 30 * DAY }),
    ]);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      tabId: 2,
      reason: expect.stringContaining('Duplicate of "Tab 1"'),
    });
  });

  it('keeps an audible copy even when a silent copy is newer', async () => {
    const suggestions = await run([
      tab({ id: 1, url, lastAccessed: NOW - 5 * DAY, audible: true }),
      tab({ id: 2, url, lastAccessed: NOW - 1 * DAY }),
    ]);
    expect(suggestions.map((s) => s.tabId)).toEqual([2]);
  });

  it('keeps the lowest id when copies were last used at the same time', async () => {
    const suggestions = await run([
      tab({ id: 7, url, lastAccessed: NOW - DAY }),
      tab({ id: 4, url, lastAccessed: NOW - DAY }),
    ]);
    expect(suggestions.map((s) => s.tabId)).toEqual([7]);
  });

  it('keeps the lowest id when no copy has a lastAccessed time', async () => {
    const suggestions = await run([
      tab({ id: 9, url, lastAccessed: undefined }),
      tab({ id: 3, url, lastAccessed: undefined }),
    ]);
    expect(suggestions.map((s) => s.tabId)).toEqual([9]);
  });

  it('keeps one copy even when every copy is stale', async () => {
    const suggestions = await run([
      tab({ id: 1, url, lastAccessed: NOW - 30 * DAY }),
      tab({ id: 2, url, lastAccessed: NOW - 20 * DAY }),
      tab({ id: 3, url, lastAccessed: NOW - 40 * DAY }),
    ]);
    expect(suggestions.map((s) => s.tabId)).toEqual([1, 3]);
  });
});
