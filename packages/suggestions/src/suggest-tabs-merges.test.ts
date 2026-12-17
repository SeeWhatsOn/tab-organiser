import { describe, expect, it } from 'vitest';
import { suggestTabs, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const ARTICLE = 'https://news.example/story';

function tab(id: number, url: string, overrides: Partial<TabSnapshot> = {}): TabSnapshot {
  return {
    id,
    url,
    title: 'Big story',
    lastAccessed: NOW - id * 1000,
    pinned: false,
    audible: false,
    ...overrides,
  };
}

type ParamAnswer = { id: unknown; kind: string; reason: string };

const ALL_DISPLAY = [1, 2, 3].map((id) => ({ id, kind: 'display', reason: 'Changes the layout' }));

/** Asks for merges from a fake model. Unless told otherwise, it calls every param harmless. */
async function findMerges(
  tabs: TabSnapshot[],
  {
    params = ALL_DISPLAY,
    protectedSites,
  }: { params?: ParamAnswer[]; protectedSites?: string[] } = {},
) {
  const prompts: string[] = [];
  const result = await suggestTabs({
    tabs,
    now: NOW,
    protectedSites,
    aiKinds: ['merges'],
    ai: async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({ params });
    },
  });
  const ids = result.merges.map(({ keep, close }) => ({
    keep: keep.tabId,
    close: close.map(({ tabId }) => tabId),
  }));
  return { ...result, ids, prompts };
}

describe('suggestTabs: merges from the AI', () => {
  it('keeps the most recently used tab and lists the others to close, with the AI reason', async () => {
    const { merges } = await findMerges([
      tab(2, `${ARTICLE}?view=print`),
      tab(1, `${ARTICLE}#comments`),
      tab(3, ARTICLE),
    ]);
    expect(merges).toEqual([
      {
        keep: { tabId: 1, title: 'Big story', url: `${ARTICLE}#comments` },
        close: [
          { tabId: 2, title: 'Big story', url: `${ARTICLE}?view=print` },
          { tabId: 3, title: 'Big story', url: ARTICLE },
        ],
        reason: 'Changes the layout',
      },
    ]);
  });

  it('asks the AI what each unclear param does, and nothing about other tabs', async () => {
    const { prompts } = await findMerges([
      tab(1, `${ARTICLE}?utm_source=mail`),
      tab(2, `${ARTICLE}?view=print&lang=en`),
      tab(3, `${ARTICLE}?view=full&lang=en`),
      tab(4, 'https://private.example/other?mood=secret', { title: 'Diary' }),
    ]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('1. "view" on the page "Big story": not set, print, full');
    expect(prompts[0]).toContain('2. "lang" on the page "Big story": not set, en');
    expect(prompts[0]).not.toMatch(/Diary|mood|secret|utm_source/);
  });

  it('never asks about an incognito tab, or pairs one with a normal tab', async () => {
    const { prompts, ids } = await findMerges([
      tab(1, `${ARTICLE}?view=full`),
      tab(2, `${ARTICLE}?view=print`, { incognito: true }),
      tab(3, `${ARTICLE}#top`, { incognito: true }),
    ]);
    expect(prompts).toEqual([]);
    expect(ids).toEqual([]);
  });

  it('does not ask about a param that is the same in every tab', async () => {
    const { prompts, ids } = await findMerges([
      tab(1, `${ARTICLE}?lang=en`),
      tab(2, `${ARTICLE}?lang=en#top`),
    ]);
    expect(prompts).toEqual([]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });

  it.each([
    ['says the param picks other content', [{ id: 1, kind: 'content', reason: 'Picks a city' }]],
    ['does not mention the param', []],
    ['gives a kind we do not know', [{ id: 1, kind: 'maybe', reason: 'Not sure' }]],
    ['gives no reason', [{ id: 1, kind: 'display', reason: ' ' }]],
    [
      'contradicts itself',
      [
        { id: 1, kind: 'content', reason: 'Picks a city' },
        { id: 1, kind: 'display', reason: 'Layout' },
      ],
    ],
  ])('does not merge when the AI %s', async (_name, params) => {
    const tabs = [tab(1, `${ARTICLE}?city=leeds`), tab(2, `${ARTICLE}?city=york`)];
    expect((await findMerges(tabs, { params })).ids).toEqual([]);
  });

  it('merges within each value of a param that picks other content', async () => {
    const { merges } = await findMerges(
      [
        tab(1, `${ARTICLE}?city=leeds`),
        tab(2, `${ARTICLE}?city=york`),
        tab(3, `${ARTICLE}?city=leeds&view=print`),
        tab(4, `${ARTICLE}?city=york&view=print`),
      ],
      {
        params: [
          { id: 1, kind: 'content', reason: 'Picks a city' },
          { id: '2', kind: 'tracking', reason: 'Says where you came from' },
        ],
      },
    );
    expect(merges.map(({ keep, close, reason }) => [keep.tabId, close[0]?.tabId, reason])).toEqual([
      [1, 3, 'Says where you came from'],
      [2, 4, 'Says where you came from'],
    ]);
  });
});

describe('suggestTabs: params that point to a different page', () => {
  it.each([
    ['video', 'https://video.example/watch?v=abc', 'https://video.example/watch?v=xyz'],
    ['search', 'https://search.example/?q=cats', 'https://search.example/?q=dogs'],
    ['id', 'https://shop.example/item?productId=a', 'https://shop.example/item?productId=b'],
    ['one without the param', 'https://shop.example/list', 'https://shop.example/list?page=two'],
    ['unknown param with a number', 'https://a.example/x?thing=12', 'https://a.example/x?thing=13'],
    ['app route', 'https://app.example/#/home', 'https://app.example/#/settings'],
    ['email', 'https://mail.example/u/#inbox/abc', 'https://mail.example/u/#inbox/def'],
    ['sheet', 'https://docs.example/s/edit#gid=0', 'https://docs.example/s/edit#gid=1'],
    ['path', 'https://a.example/x', 'https://a.example/y'],
    ['not a web page', 'chrome://settings/?a', 'chrome://settings/?b'],
  ])('does not ask about or merge: %s', async (_name, first, second) => {
    const { ids, prompts } = await findMerges([tab(1, first), tab(2, second)]);
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  it('does not merge tabs with different titles', async () => {
    const { ids } = await findMerges([
      tab(1, 'https://code.example/me?tab=stars', { title: 'My stars' }),
      tab(2, 'https://code.example/me?tab=projects', { title: 'My projects' }),
    ]);
    expect(ids).toEqual([]);
  });

  it.each([
    ['tracking', 'https://video.example/watch?v=abc&utm_source=x&fbclid=99', '?v=abc'],
    ['order of params', 'https://video.example/watch?v=abc&list=def', '?list=def&v=abc'],
    ['text link', 'https://video.example/watch#:~:text=a=b/c', ''],
  ])('merges without asking the AI when only this differs: %s', async (_name, first, params) => {
    const { ids, merges, prompts } = await findMerges([
      tab(1, first),
      tab(2, `https://video.example/watch${params}`),
    ]);
    expect(prompts).toEqual([]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
    expect(merges[0]?.reason).toBe('Only tracking or the place on the page differs');
  });

  it('ignores an unread count in the title', async () => {
    const { ids } = await findMerges([
      tab(1, ARTICLE, { title: '(3) Big story' }),
      tab(2, `${ARTICLE}?view=print`),
    ]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });
});

describe('suggestTabs: merges that are safe to accept', () => {
  it('keeps a pinned or audible tab over a more recent one', async () => {
    for (const isProtected of [{ pinned: true }, { audible: true }]) {
      const { ids } = await findMerges([
        tab(1, ARTICLE),
        tab(2, `${ARTICLE}?view=print`, isProtected),
      ]);
      expect(ids).toEqual([{ keep: 2, close: [1] }]);
    }
  });

  it('never closes a pinned or audible tab', async () => {
    const pinned = tab(1, ARTICLE, { pinned: true });
    const audible = tab(2, `${ARTICLE}?view=print`, { audible: true });
    expect((await findMerges([pinned, audible])).ids).toEqual([]);
    const { ids } = await findMerges([pinned, audible, tab(3, `${ARTICLE}#top`)]);
    expect(ids).toEqual([{ keep: 1, close: [3] }]);
  });

  it('does not ask about or merge tabs on a site the user protects', async () => {
    const tabs = [tab(1, ARTICLE), tab(2, `${ARTICLE}?view=print`)];
    const { ids, prompts } = await findMerges(tabs, { protectedSites: ['news.example'] });
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  it('includes tabs that are already in a group', async () => {
    const { ids } = await findMerges([
      tab(1, ARTICLE),
      tab(2, `${ARTICLE}?view=print`, { isGrouped: true }),
    ]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });

  it('leaves tabs with identical URLs to the duplicate rule', async () => {
    const { close, ids, prompts } = await findMerges([tab(1, ARTICLE), tab(2, ARTICLE)]);
    expect(close).toEqual([expect.objectContaining({ tabId: 2 })]);
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  // Otherwise accepting both lists could close every copy.
  it('never keeps a tab that the duplicate rule suggests closing', async () => {
    const { close, ids } = await findMerges([
      tab(1, `${ARTICLE}?view=print`),
      tab(2, ARTICLE),
      tab(3, ARTICLE),
    ]);
    expect(close.map(({ tabId }) => tabId)).toEqual([3]);
    expect(ids).toEqual([{ keep: 1, close: [2, 3] }]);
  });
});
