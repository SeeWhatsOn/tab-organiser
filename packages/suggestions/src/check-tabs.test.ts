import { describe, expect, it } from 'vitest';
import { checkTabs, type CheckTabsInput, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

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

function check(tabs: TabSnapshot[], settings: Omit<CheckTabsInput, 'tabs' | 'now'> = {}) {
  return checkTabs({ tabs, now: NOW, ...settings });
}

/** Tabs 1, 2, 3… where tab 1 was looked at most recently. */
function tabsByAge(count: number): TabSnapshot[] {
  return Array.from({ length: count }, (_, i) => tab({ id: i + 1, lastAccessed: NOW - i * HOUR }));
}

function withOwnTopic(each: TabSnapshot): TabSnapshot {
  return { ...each, topic: `Topic ${each.id}` };
}

describe('checkTabs: stale tabs', () => {
  it('lists tabs not looked at for the given time, including exactly that long', () => {
    const { staleIds } = check(
      [
        tab({ id: 1, lastAccessed: NOW - 6 * HOUR + 1 }),
        tab({ id: 2, lastAccessed: NOW - 6 * HOUR }),
        tab({ id: 3, lastAccessed: NOW - 2 * DAY }),
        tab({ id: 4, lastAccessed: undefined }),
      ],
      { staleAfterMs: 6 * HOUR },
    );
    expect(staleIds).toEqual([2, 3]);
  });

  it('uses seven days when no time is given', () => {
    const { staleIds } = check([
      tab({ id: 1, lastAccessed: NOW - 6 * DAY }),
      tab({ id: 2, lastAccessed: NOW - 7 * DAY }),
    ]);
    expect(staleIds).toEqual([2]);
  });
});

describe('checkTabs: protected tabs', () => {
  it('lists pinned tabs, tabs playing audio and tabs on listed sites, and never as stale', () => {
    const old = NOW - 30 * DAY;
    const result = check(
      [
        tab({ id: 1, lastAccessed: old, pinned: true }),
        tab({ id: 2, lastAccessed: old, audible: true }),
        tab({ id: 3, lastAccessed: old, url: 'https://mail.test/inbox' }),
        tab({ id: 4, lastAccessed: old }),
      ],
      { protectedSites: ['mail.test'] },
    );
    expect(result.protectedIds).toEqual([1, 2, 3]);
    expect(result.staleIds).toEqual([4]);
  });

  it.each([
    ['example.com', 'https://example.com/a?b=c#d'],
    ['example.com', 'https://www.example.com/'],
    ['example.com', 'https://docs.team.example.com/'],
    ['example.com', 'http://example.com:8080/'],
    ['www.example.com', 'https://example.com/'],
    ['www.example.com', 'https://docs.example.com/'],
    ['*.example.com', 'https://example.com/'],
    ['  Example.COM  ', 'https://example.com/'],
    ['https://www.example.com/inbox?x=1', 'https://example.com/other'],
    ['bücher.example', 'https://xn--bcher-kva.example/'],
    ['localhost:3000', 'http://localhost:5173/'],
  ])('site %j protects %s', (site, url) => {
    expect(check([tab({ id: 1, url })], { protectedSites: [site] }).protectedIds).toEqual([1]);
  });

  it.each([
    ['example.com', 'https://notexample.com/'],
    ['example.com', 'https://example.com.evil.test/'],
    ['example.com', 'https://other.test/?next=example.com'],
    ['docs.example.com', 'https://example.com/'],
    ['docs.example.com', 'https://mail.example.com/'],
    // One word is a single computer name, such as localhost, not a whole ending.
    ['com', 'https://example.com/'],
    ['example.com', 'about:blank'],
    ['example.com', 'not a url'],
    ['', 'about:blank'],
    ['two words', 'https://example.com/'],
  ])('site %j does not protect %s', (site, url) => {
    expect(check([tab({ id: 1, url })], { protectedSites: [site] }).protectedIds).toEqual([]);
  });
});

describe('checkTabs: duplicates', () => {
  const url = 'https://example.com/same';

  it('lists every copy, the one to keep and the extras', () => {
    const { duplicates } = check([
      tab({ id: 1, url, lastAccessed: NOW - DAY }),
      tab({ id: 2, url }),
      tab({ id: 3 }),
      tab({ id: 4, url: `${url}?page=2` }),
      tab({ id: 5, url: `${url}#part` }),
    ]);
    expect(duplicates).toEqual([{ url, tabIds: [1, 2], keepId: 2, extraIds: [1] }]);
  });

  it('keeps a copy on a protected site, and never lists a protected copy as an extra', () => {
    const { duplicates } = check([tab({ id: 1, url }), tab({ id: 2, url })], {
      protectedSites: ['example.com'],
    });
    expect(duplicates).toEqual([{ url, tabIds: [1, 2], keepId: 1, extraIds: [] }]);
  });
});

describe('checkTabs: tab budget', () => {
  it('is not over budget at exactly the maximum', () => {
    const result = check(tabsByAge(3), { budget: { maxTabs: 3 } });
    expect(result.tabs).toEqual({ count: 3, max: 3, over: 0 });
    expect(result.parkFirstIds).toEqual([]);
  });

  it('picks just enough tabs to park, the longest unseen first', () => {
    const result = check(tabsByAge(5), { budget: { maxTabs: 3 } });
    expect(result.tabs).toEqual({ count: 5, max: 3, over: 2 });
    expect(result.parkFirstIds).toEqual([5, 4]);
  });

  it('allows 30 tabs when no budget is given', () => {
    expect(check(tabsByAge(30)).parkFirstIds).toEqual([]);
    expect(check(tabsByAge(31)).parkFirstIds).toEqual([31]);
  });

  it('uses the default for a limit that is left out', () => {
    expect(check(tabsByAge(3), { budget: { maxTabs: 50 } }).topics.max).toBe(8);
    expect(check(tabsByAge(3), { budget: { maxTopics: 2 } }).tabs.max).toBe(30);
  });

  it('has no tab limit when the maximum is Infinity', () => {
    const result = check(tabsByAge(40), { budget: { maxTabs: Infinity } });
    expect(result.tabs.over).toBe(0);
    expect(result.parkFirstIds).toEqual([]);
  });

  it('picks the lowest id first on a tie, and tabs with an unknown time last', () => {
    const result = check(
      [
        tab({ id: 1, lastAccessed: undefined }),
        tab({ id: 4, lastAccessed: NOW - DAY }),
        tab({ id: 3, lastAccessed: NOW - DAY }),
        tab({ id: 2 }),
      ],
      { budget: { maxTabs: 0 } },
    );
    expect(result.parkFirstIds).toEqual([3, 4, 2, 1]);
  });

  it('counts protected tabs but never picks them, even if that leaves it over budget', () => {
    const result = check(
      [
        tab({ id: 1, lastAccessed: NOW - 9 * DAY, pinned: true }),
        tab({ id: 2, lastAccessed: NOW - 8 * DAY, audible: true }),
        tab({ id: 3, lastAccessed: NOW - 7 * DAY, url: 'https://mail.test/' }),
        tab({ id: 4 }),
      ],
      { budget: { maxTabs: 1 }, protectedSites: ['mail.test'] },
    );
    expect(result.tabs.over).toBe(3);
    expect(result.parkFirstIds).toEqual([4]);
  });
});

describe('checkTabs: tabs to leave alone, such as the one the user is on', () => {
  const url = 'https://example.com/same';
  const tabs = [
    tab({ id: 1, url, lastAccessed: NOW - 9 * DAY }),
    tab({ id: 2, url }),
    tab({ id: 3, lastAccessed: NOW - 8 * DAY }),
  ];

  it('counts them but leaves them out of every list of tabs to act on', () => {
    const result = check(tabs, { budget: { maxTabs: 2 }, skipTabIds: [1] });
    expect(result.tabs).toEqual({ count: 3, max: 2, over: 1 });
    expect(result.parkFirstIds).toEqual([3]);
    expect(result.staleIds).toEqual([3]);
    expect(result.duplicates).toEqual([{ url, tabIds: [1, 2], keepId: 2, extraIds: [] }]);
  });

  it('does not call them protected, so they can be picked when not skipped', () => {
    expect(check(tabs, { skipTabIds: [1] }).protectedIds).toEqual([]);
    expect(check(tabs).staleIds).toEqual([1, 3]);
  });
});

describe('checkTabs: topic budget', () => {
  const tabs = [
    tab({ id: 1, topic: 'Work', lastAccessed: NOW - 20 * DAY }),
    tab({ id: 2, topic: 'Work', lastAccessed: NOW }),
    tab({ id: 3, topic: 'Travel', lastAccessed: NOW - 5 * DAY }),
    tab({ id: 4, topic: 'Travel', lastAccessed: NOW - 9 * DAY }),
    tab({ id: 5, topic: 'Recipes', lastAccessed: NOW - 2 * DAY }),
    tab({ id: 6, lastAccessed: NOW - 30 * DAY }),
  ];

  it('picks the whole topic that was looked at longest ago', () => {
    const result = check(tabs, { budget: { maxTopics: 2 } });
    expect(result.topics).toEqual({ count: 3, max: 2, over: 1 });
    expect(result.parkFirstIds).toEqual([4, 3]);
  });

  it('counts tabs picked for the topic budget towards the tab budget', () => {
    const result = check(tabs, { budget: { maxTabs: 3, maxTopics: 2 } });
    expect(result.parkFirstIds).toEqual([6, 4, 3]);
  });

  it('leaves a topic alone if one of its tabs must stay open', () => {
    const pinned = tabs.map((t) => (t.id === 3 ? { ...t, pinned: true } : t));
    expect(check(pinned, { budget: { maxTopics: 2 } }).parkFirstIds).toEqual([5]);
    const skipped = check(tabs, { budget: { maxTopics: 2 }, skipTabIds: [4] });
    expect(skipped.parkFirstIds).toEqual([5]);
  });

  it('allows 8 topics when no budget is given', () => {
    expect(check(tabsByAge(8).map(withOwnTopic)).parkFirstIds).toEqual([]);
    expect(check(tabsByAge(9).map(withOwnTopic)).parkFirstIds).toEqual([9]);
  });

  it('is never over the topic budget when no tab has a topic', () => {
    const result = check([tab({ id: 1 }), tab({ id: 2 })], { budget: { maxTopics: 0 } });
    expect(result.topics).toEqual({ count: 0, max: 0, over: 0 });
    expect(result.parkFirstIds).toEqual([]);
  });
});

describe('checkTabs: incognito duplicates', () => {
  const url = 'https://example.com/same';

  it('never pairs an incognito tab with a normal copy', () => {
    const { duplicates } = check([tab({ id: 1, url }), tab({ id: 2, url, incognito: true })]);
    expect(duplicates).toEqual([]);
  });

  it('still pairs two incognito copies, apart from the normal ones', () => {
    const { duplicates } = check([
      tab({ id: 1, url }),
      tab({ id: 2, url, incognito: true }),
      tab({ id: 3, url, incognito: false }),
      tab({ id: 4, url, incognito: true }),
    ]);
    expect(duplicates.map(({ tabIds }) => tabIds)).toEqual([
      [1, 3],
      [2, 4],
    ]);
  });
});
