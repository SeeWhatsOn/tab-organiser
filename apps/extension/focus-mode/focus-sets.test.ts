import { describe, expect, it } from 'vitest';
import type { ParkedTab } from '../park-list/park-list';
import type { OpenTab } from '../tab-budget/open-tab';
import { listFocusChoices, listFocusSets, pickTabsToSetAside, releaseFocusSet } from './focus-sets';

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

function parked(id: number, change: Partial<ParkedTab> = {}): ParkedTab {
  return { url: `https://example.com/${id}`, title: `Page ${id}`, parkedAt: NOW, ...change };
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

describe('listFocusSets', () => {
  const first = { name: 'Work', startedAt: NOW };
  const second = { name: 'Work', startedAt: NOW + HOUR };

  it('keeps the tabs of each focus apart, the newest focus first', () => {
    const tabs = [
      parked(1, { focus: first }),
      parked(2),
      parked(3, { focus: second }),
      parked(4, { focus: first }),
    ];
    expect(listFocusSets(tabs)).toEqual([
      { ...second, urls: ['https://example.com/3'] },
      { ...first, urls: ['https://example.com/1', 'https://example.com/4'] },
    ]);
  });

  it('is empty once every tab has been restored or removed', () => {
    expect(listFocusSets([parked(1)])).toEqual([]);
  });
});

describe('releaseFocusSet', () => {
  it('turns the tabs of one focus into ordinary parked tabs, still under one name', () => {
    const released = { name: 'Work', startedAt: NOW };
    const other = parked(3, { focus: { name: 'Work', startedAt: NOW + HOUR } });
    const tabs = [
      parked(1, { focus: released, topic: 'Trip' }),
      parked(2, { focus: released, starred: true, snoozedUntil: NOW + 9 * HOUR }),
      other,
      parked(4),
    ];
    // Their 30 days start now, or an old focus would expire the moment it ends.
    const at = NOW + 2 * HOUR;
    expect(releaseFocusSet(tabs, NOW, at)).toEqual([
      parked(1, { parkedAt: at, topic: 'Set aside for Work' }),
      parked(2, {
        parkedAt: at,
        topic: 'Set aside for Work',
        starred: true,
        snoozedUntil: NOW + 9 * HOUR,
      }),
      other,
      parked(4),
    ]);
  });
});
