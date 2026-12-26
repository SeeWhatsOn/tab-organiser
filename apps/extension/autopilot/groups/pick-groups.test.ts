import { describe, expect, it } from 'vitest';
import type { OpenTab } from '../../open-tabs/open-tab';
import { groupsToCollapse, pickTabsToGroup, pickTabsToSave, splitByGroup } from './pick-groups';
import type { AutopilotRules } from '../pick-tabs-to-park';
import { pickTabsToSleepInRun } from '../sleep/pick-tabs-to-sleep';

const NOW = Date.UTC(2026, 11, 26, 12);
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const RULES: AutopilotRules = {
  maxTabs: 30,
  protectedSites: ['mail.test'],
  staleAfterMs: 7 * DAY,
  parksTabs: false,
  groupsTabs: true,
  saveAfterMs: 2 * DAY,
  sleepAfterMs: 2 * HOUR,
};

function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    lastAccessed: NOW - 3 * DAY,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    windowId: 1,
    ...change,
  };
}

const ids = (tabs: OpenTab[]) => tabs.map(({ id }) => id);
const inJapan = (id: number, change: Partial<OpenTab> = {}) =>
  tab(id, { groupId: 5, isGrouped: true, ...change });
const aboutJapan = (id: number, change: Partial<OpenTab> = {}) =>
  tab(id, { task: 'Japan', ...change });
const pick = (tabs: OpenTab[], grouped: [number, string][] = [], rules = RULES) =>
  ids(pickTabsToGroup(tabs, rules, grouped));
const IN_USE: [string, Partial<OpenTab>][] = [
  ['pinned', { pinned: true }],
  ['playing audio', { audible: true }],
  ['on a protected site', { url: 'https://mail.test/inbox' }],
  ['in view', { active: true }],
  ['incognito', { incognito: true }],
  ['a Chrome page', { url: 'chrome://settings/' }],
];

describe('pickTabsToSave', () => {
  it('picks whole groups that nobody used for two days, and no loose tabs', () => {
    const tabs = [inJapan(1), inJapan(2, { lastAccessed: NOW - 2 * DAY }), tab(3)];
    expect(ids(pickTabsToSave(tabs, RULES, NOW))).toEqual([1, 2]);
  });

  it('leaves a whole group open while one of its tabs is still used', () => {
    const tabs = [
      inJapan(1),
      inJapan(2, { lastAccessed: NOW - 2 * DAY + 1 }),
      tab(3, { groupId: 6 }),
    ];
    expect(ids(pickTabsToSave(tabs, RULES, NOW))).toEqual([3]);
  });

  it.each([
    ...IN_USE,
    ['still loading', { isLoading: true }],
    ['without a known last use', { lastAccessed: undefined }],
  ] as [string, Partial<OpenTab>][])(
    'leaves a whole group open when one tab is %s',
    (_name, change) => {
      expect(pickTabsToSave([inJapan(1), inJapan(2, change)], RULES, NOW)).toEqual([]);
    },
  );

  it('picks nothing when saving is off', () => {
    const { saveAfterMs: _, ...off } = RULES;
    expect(pickTabsToSave([inJapan(1)], off, NOW)).toEqual([]);
  });

  it('handles each group by itself', () => {
    const tabs = [inJapan(1), tab(2, { groupId: 6 }), inJapan(3)];
    expect(splitByGroup(tabs).map(ids)).toEqual([[1, 3], [2]]);
  });

  it('comes before sleeping, so a group with a shorter time is not put to sleep first', () => {
    const rules = { ...RULES, saveAfterMs: HOUR };
    const tabs = [inJapan(1), tab(2)];
    expect(ids(pickTabsToSleepInRun(tabs, rules, NOW))).toEqual([2]);
  });
});

describe('pickTabsToGroup', () => {
  it('picks two or more tabs of one task in the same window', () => {
    const tabs = [aboutJapan(1), aboutJapan(2), tab(3), tab(4, { task: 'Tax' })];
    expect(pick(tabs)).toEqual([1, 2]);
    expect(pick([aboutJapan(1), aboutJapan(2, { windowId: 2 })])).toEqual([]);
  });

  it('adds a single tab to the open group of its task in the same window', () => {
    const open = tab(9, { groupId: 5, groupTitle: 'japan', isGrouped: true, task: 'japan' });
    expect(pick([aboutJapan(1), open])).toEqual([1]);
    expect(pick([aboutJapan(1), { ...open, windowId: 2 }])).toEqual([]);
  });

  it.each(IN_USE)('never picks a tab that is %s', (_name, change) => {
    expect(pick([aboutJapan(1, change), aboutJapan(2), aboutJapan(3)])).toEqual([2, 3]);
  });

  it('never takes tabs out of a group', () => {
    const inOther = { groupId: 5, groupTitle: 'My things', isGrouped: true };
    expect(
      pick([aboutJapan(1, inOther), aboutJapan(2, inOther), aboutJapan(3), aboutJapan(4)]),
    ).toEqual([3, 4]);
  });

  it('never groups a tab again that was taken out of the group it was put in', () => {
    const tabs = [aboutJapan(1), aboutJapan(2), aboutJapan(3)];
    expect(pick(tabs, [[1, 'Japan']])).toEqual([2, 3]);
    expect(pick(tabs, [[1, 'Tax']])).toEqual([1, 2, 3]);
  });

  it('picks nothing when grouping is off', () => {
    expect(pick([aboutJapan(1), aboutJapan(2)], [], { ...RULES, groupsTabs: false })).toEqual([]);
  });
});

describe('groupsToCollapse', () => {
  const asleep = { discarded: true };
  it('finds the groups whose tabs are all asleep', () => {
    const tabs = [
      { groupId: 1, ...asleep },
      { groupId: 1, ...asleep },
      { groupId: 2, ...asleep },
      { groupId: 2, discarded: false },
      { groupId: undefined, ...asleep },
    ];
    expect(groupsToCollapse(tabs)).toEqual([1]);
  });
});
