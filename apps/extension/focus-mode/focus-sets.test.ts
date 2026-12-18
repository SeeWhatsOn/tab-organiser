import { describe, expect, it } from 'vitest';
import type { Session } from '../sessions/session-list';
import type { OpenTab } from '../open-tabs/open-tab';
import { listFocusChoices, listFocusSets, pickTabsToSetAside } from './focus-sets';

const NOW = Date.UTC(2026, 9, 6, 12);
const HOUR = 60 * 60_000;

function open(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    windowId: 1,
    ...change,
  };
}

describe('listFocusChoices', () => {
  const groups = [
    { id: 10, title: 'Work' },
    { id: 20, title: ' Work ' },
    { id: 30, title: '' },
    { id: 40, title: 'Empty' },
    { id: 50 },
  ];

  it('offers each tab group, joining groups with the same name in different windows', () => {
    const tabs = [
      { id: 1, groupId: 10 },
      { id: 2, groupId: -1 },
      { id: 3, groupId: 20 },
      { id: 4, groupId: 30 },
      { id: 5, groupId: 50 },
    ];
    expect(listFocusChoices(tabs, groups).map(({ name, tabIds }) => ({ name, tabIds }))).toEqual([
      { name: 'Work', tabIds: [1, 3] },
      { name: 'Unnamed group', tabIds: [4] },
      { name: 'Unnamed group', tabIds: [5] },
    ]);
  });

  it('gives every choice its own key', () => {
    const tabs = groups.map(({ id }) => ({ id, groupId: id }));
    const keys = listFocusChoices(tabs, groups).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

function pick(tabs: OpenTab[], keepIds: number[] = []): number[] {
  return pickTabsToSetAside(tabs, keepIds, ['mail.test']).map(({ id }) => id);
}

describe('pickTabsToSetAside', () => {
  it('picks every tab outside the focus, in all windows', () => {
    expect(pick([open(1), open(2), open(3, { windowId: 2 })], [1])).toEqual([2, 3]);
  });

  it.each([
    ['in view in its window', { active: true }],
    ['pinned', { pinned: true }],
    ['playing audio', { audible: true }],
    ['on a protected site', { url: 'https://mail.test/inbox' }],
    ['incognito', { incognito: true }],
    ['not a web page', { url: 'chrome://newtab/' }],
  ])('leaves a tab that is %s', (_name, change) => {
    expect(pick([open(1, change), open(2)])).toEqual([2]);
  });

  it('leaves both halves of the split view the user is looking at', () => {
    const tabs = [
      open(1, { active: true, splitViewId: 5 }),
      open(2, { splitViewId: 5 }),
      open(3, { splitViewId: 6 }),
    ];
    expect(pick(tabs)).toEqual([3]);
  });
});

function session(id: string, startedAt: number | undefined, pages: number[]): Session {
  return {
    id,
    name: 'Work',
    summary: '',
    createdAt: NOW,
    pages: pages.map((each) => ({ url: `https://example.com/${each}`, title: `Page ${each}` })),
    ...(startedAt !== undefined && { focus: { startedAt } }),
  };
}

describe('listFocusSets', () => {
  it('lists the sessions that are a focus that is on, the newest focus first', () => {
    const sessions = [
      session('a', NOW, [1, 4]),
      session('b', undefined, [2]),
      session('c', NOW + HOUR, [3]),
    ];
    expect(listFocusSets(sessions)).toEqual([
      { sessionId: 'c', name: 'Work', startedAt: NOW + HOUR, urls: ['https://example.com/3'] },
      {
        sessionId: 'a',
        name: 'Work',
        startedAt: NOW,
        urls: ['https://example.com/1', 'https://example.com/4'],
      },
    ]);
  });

  it('is empty when no focus is on', () => {
    expect(listFocusSets([session('b', undefined, [2])])).toEqual([]);
  });
});
