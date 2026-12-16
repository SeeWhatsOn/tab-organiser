import { describe, expect, it } from 'vitest';
import { suggestTabs, type AiKind, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);

// Chrome's ids look like this. Small models group worse when they have to copy them.
const LASAGNE = 1_283_746_397;
const INBOX = 1_283_746_085;
const PASTA = 1_283_746_912;

const tabs = [
  tab(LASAGNE, 'Easy lasagne'),
  { ...tab(INBOX, 'Inbox'), pinned: true },
  tab(PASTA, 'Fresh pasta'),
];

function tab(id: number, title: string): TabSnapshot {
  const url = `https://example.com/${title.toLowerCase().replaceAll(' ', '-')}`;
  return { id, url, title, lastAccessed: NOW, pinned: false, audible: false };
}

/** Asks a fake model that gives these replies in order. */
async function ask(kind: AiKind, replies: unknown[], open: TabSnapshot[] = tabs) {
  const prompts: string[] = [];
  const result = await suggestTabs({
    tabs: open,
    now: NOW,
    aiKinds: [kind],
    ai: async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify(replies[prompts.length - 1]);
    },
  });
  return { ...result, prompts };
}

function group(tabIds: unknown[], reason = 'Both recipes', name = 'Cooking') {
  return { groups: [{ name, tabIds, reason }] };
}

describe('suggestTabs: short tab numbers for the AI', () => {
  it('numbers the tabs it asks about for groups, and returns their real ids', async () => {
    const { groups, prompts } = await ask('groups', [group([1, '2'])]);
    expect(prompts[0]).toContain('1\tEasy lasagne\t');
    expect(prompts[0]).toContain('2\tFresh pasta\t');
    expect(prompts[0]).not.toContain('1283746');
    expect(groups).toEqual([{ name: 'Cooking', tabIds: [LASAGNE, PASTA], reason: 'Both recipes' }]);
  });

  it('does the same for read-later hints', async () => {
    const { readLater, prompts } = await ask('readLater', [
      { readLater: [{ tabId: 2, reason: 'A long recipe' }] },
    ]);
    expect(prompts[0]).toContain('2\tFresh pasta\t');
    expect(prompts[0]).not.toContain('1283746');
    expect(readLater).toEqual([
      {
        tabId: PASTA,
        title: 'Fresh pasta',
        url: 'https://example.com/fresh-pasta',
        reason: 'A long recipe',
      },
    ]);
  });

  it('ignores numbers that are not in the list, even a real tab id', async () => {
    const { groups } = await ask('groups', [group([0, 1, 2, 3, -1, 1.5, INBOX])]);
    expect(groups.map(({ tabIds }) => tabIds)).toEqual([[LASAGNE, PASTA]]);
  });

  it('keeps the same numbers when it asks again', async () => {
    const { groups, prompts } = await ask('groups', [{ note: 'no groups' }, group([1, 2])]);
    expect(prompts[1]).toContain('2\tFresh pasta\t');
    expect(prompts[1]).not.toContain('1283746');
    expect(groups.map(({ tabIds }) => tabIds)).toEqual([[LASAGNE, PASTA]]);
  });
});

// The user never sees the numbers, so "tab 2" would mean nothing, or the wrong tab.
describe('suggestTabs: tab numbers in the text the user sees', () => {
  it.each([
    ['Tabs 1 and 2 are recipes', 'These tabs are recipes'],
    ['Recipes (tabs 1, 2)', 'Recipes (these tabs)'],
    ['Tab 1 is baked and tab 2 is boiled', '"Easy lasagne" is baked and "Fresh pasta" is boiled'],
    ['Tab IDs 1 & 2 share a topic', 'These tabs share a topic'],
    ['Tab 7 and 2 recipes', 'Tab 7 and 2 recipes'],
    ['Top 2 recipes for 2026', 'Top 2 recipes for 2026'],
  ])('turns the reason %j into %j', async (reason, shown) => {
    const { groups } = await ask('groups', [group([1, 2], reason)]);
    expect(groups[0]?.reason).toBe(shown);
  });

  it('covers group names and read-later reasons too', async () => {
    const { groups } = await ask('groups', [group([1, 2], 'Both recipes', 'Tabs 1-2')]);
    expect(groups[0]?.name).toBe('These tabs');
    const { readLater } = await ask('readLater', [
      { readLater: [{ tabId: 2, reason: 'Tab 2 is a long recipe' }] },
    ]);
    expect(readLater[0]?.reason).toBe('"Fresh pasta" is a long recipe');
  });

  it('leaves a product name from a tab title alone', async () => {
    const open = [tab(LASAGNE, 'Galaxy Tab 2 review'), tab(PASTA, 'Galaxy Tab 2 deals')];
    const { groups } = await ask('groups', [group([1, 2], 'About the Galaxy Tab 2')], open);
    expect(groups[0]?.reason).toBe('About the Galaxy Tab 2');
  });
});
