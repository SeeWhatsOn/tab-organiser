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

/** Asks for merges from a fake model that says all these tabs, or the given ids, are one page. */
async function mergeAll(
  tabs: TabSnapshot[],
  saysSame: unknown[] = tabs.map(({ id }) => id),
  protectedSites: string[] = [],
) {
  const prompts: string[] = [];
  const result = await suggestTabs({
    tabs,
    now: NOW,
    protectedSites,
    aiKinds: ['merges'],
    ai: async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({ merges: [{ tabIds: saysSame, reason: 'Same story' }] });
    },
  });
  const ids = result.merges.map(({ keep, close }) => ({
    keep: keep.tabId,
    close: close.map(({ tabId }) => tabId),
  }));
  return { ...result, ids, prompts };
}

describe('suggestTabs: merges from the AI', () => {
  it('keeps the most recently used tab and lists the others to close, with a reason', async () => {
    const { merges } = await mergeAll([
      tab(2, `${ARTICLE}?utm_source=mail`),
      tab(1, `${ARTICLE}#comments`),
      tab(3, ARTICLE),
    ]);
    expect(merges).toEqual([
      {
        keep: { tabId: 1, title: 'Big story', url: `${ARTICLE}#comments` },
        close: [
          { tabId: 2, title: 'Big story', url: `${ARTICLE}?utm_source=mail` },
          { tabId: 3, title: 'Big story', url: ARTICLE },
        ],
        reason: 'Same story',
      },
    ]);
  });

  it('only tells the AI about tabs that could be the same page', async () => {
    const { prompts } = await mergeAll([
      tab(1, ARTICLE),
      tab(2, `${ARTICLE}?view=print`),
      tab(3, 'https://private.example/other'),
    ]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(`${ARTICLE}?view=print`);
    expect(prompts[0]).not.toContain('private.example');
  });

  it('does not suggest tabs the AI says are different', async () => {
    expect((await mergeAll([tab(1, ARTICLE), tab(2, `${ARTICLE}?view=print`)], [])).ids).toEqual(
      [],
    );
  });

  it('never merges different pages, even if the AI says they are the same', async () => {
    const { ids } = await mergeAll([
      tab(1, ARTICLE),
      tab(2, `${ARTICLE}?view=print`),
      tab(3, 'https://news.example/other'),
      tab(4, 'https://news.example/other?view=print'),
      tab(5, 'https://elsewhere.example/story'),
    ]);
    expect(ids).toEqual([
      { keep: 1, close: [2] },
      { keep: 3, close: [4] },
    ]);
  });

  it('puts each tab in one merge at most, so accepting two cannot close every copy', async () => {
    const tabs = [tab(1, ARTICLE), tab(2, `${ARTICLE}?view=print`), tab(3, `${ARTICLE}#top`)];
    const { merges } = await suggestTabs({
      tabs,
      now: NOW,
      aiKinds: ['merges'],
      ai: async () =>
        JSON.stringify({
          merges: [
            { tabIds: [1, 2], reason: 'First' },
            { tabIds: [2, 3], reason: 'Second' },
          ],
        }),
    });
    expect(merges.map(({ reason }) => reason)).toEqual(['First']);
  });

  it('can make two separate merges from tabs that could have been one', async () => {
    const tabs = ['?view=print', '?view=print#a', '?view=full', '?view=full#a'].map((end, index) =>
      tab(index + 1, `${ARTICLE}${end}`),
    );
    const { merges } = await suggestTabs({
      tabs,
      now: NOW,
      aiKinds: ['merges'],
      ai: async () =>
        JSON.stringify({
          merges: [
            { tabIds: [1, 2], reason: 'Print' },
            { tabIds: [3, 4], reason: 'Full' },
          ],
        }),
    });
    expect(merges.map(({ reason }) => reason)).toEqual(['Print', 'Full']);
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
    const { ids, prompts } = await mergeAll([tab(1, first), tab(2, second)]);
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  it('does not merge tabs with different titles', async () => {
    const { ids } = await mergeAll([
      tab(1, 'https://code.example/me?tab=stars', { title: 'My stars' }),
      tab(2, 'https://code.example/me?tab=projects', { title: 'My projects' }),
    ]);
    expect(ids).toEqual([]);
  });

  it.each([
    ['tracking', 'https://video.example/watch?v=abc&utm_source=x&fbclid=99', '?v=abc'],
    ['order of params', 'https://video.example/watch?v=abc&list=def', '?list=def&v=abc'],
    ['text link', 'https://video.example/watch#:~:text=a=b/c', ''],
  ])('can merge when only this differs: %s', async (_name, first, params) => {
    const { ids } = await mergeAll([tab(1, first), tab(2, `https://video.example/watch${params}`)]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });

  it('ignores an unread count in the title', async () => {
    const { ids } = await mergeAll([
      tab(1, ARTICLE, { title: '(3) Big story' }),
      tab(2, `${ARTICLE}?view=print`),
    ]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });
});

describe('suggestTabs: merges that are safe to accept', () => {
  it('keeps a pinned or audible tab over a more recent one', async () => {
    for (const isProtected of [{ pinned: true }, { audible: true }]) {
      const { ids } = await mergeAll([
        tab(1, ARTICLE),
        tab(2, `${ARTICLE}?view=print`, isProtected),
      ]);
      expect(ids).toEqual([{ keep: 2, close: [1] }]);
    }
  });

  it('never closes a pinned or audible tab', async () => {
    const pinned = tab(1, ARTICLE, { pinned: true });
    const audible = tab(2, `${ARTICLE}?view=print`, { audible: true });
    expect((await mergeAll([pinned, audible])).ids).toEqual([]);
    const { ids } = await mergeAll([pinned, audible, tab(3, `${ARTICLE}#top`)]);
    expect(ids).toEqual([{ keep: 1, close: [3] }]);
  });

  it('does not ask about or merge tabs on a site the user protects', async () => {
    const tabs = [tab(1, ARTICLE), tab(2, `${ARTICLE}?view=print`)];
    const { ids, prompts } = await mergeAll(tabs, [1, 2], ['news.example']);
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  it('includes tabs that are already in a group', async () => {
    const { ids } = await mergeAll([
      tab(1, ARTICLE),
      tab(2, `${ARTICLE}?view=print`, { isGrouped: true }),
    ]);
    expect(ids).toEqual([{ keep: 1, close: [2] }]);
  });

  it('leaves tabs with identical URLs to the duplicate rule', async () => {
    const { close, ids, prompts } = await mergeAll([tab(1, ARTICLE), tab(2, ARTICLE)]);
    expect(close).toEqual([expect.objectContaining({ tabId: 2 })]);
    expect(ids).toEqual([]);
    expect(prompts).toEqual([]);
  });

  // Otherwise accepting both lists could close every copy.
  it('never keeps a tab that the duplicate rule suggests closing', async () => {
    const { close, ids, prompts } = await mergeAll(
      [tab(1, `${ARTICLE}?view=print`), tab(2, ARTICLE), tab(3, ARTICLE)],
      [1, 2],
    );
    expect(close.map(({ tabId }) => tabId)).toEqual([3]);
    expect(prompts[0]).not.toContain('\n3\t');
    expect(ids).toEqual([{ keep: 1, close: [2, 3] }]);
  });
});
