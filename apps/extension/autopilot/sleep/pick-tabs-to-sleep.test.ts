import { describe, expect, it } from 'vitest';
import type { OpenTab } from '../../open-tabs/open-tab';
import type { AutopilotRules } from '../pick-tabs-to-park';
import { pickTabsToSleep, pickTabsToSleepInRun } from './pick-tabs-to-sleep';

const NOW = Date.UTC(2026, 9, 6, 12);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RULES = { protectedSites: ['mail.test'], sleepAfterMs: 120 * MINUTE };

function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    lastAccessed: NOW - 3 * 60 * MINUTE,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

const pickIds = (tabs: OpenTab[]) => pickTabsToSleep(tabs, RULES, NOW).map(({ id }) => id);

describe('pickTabsToSleep', () => {
  it('picks tabs once they have been idle for the chosen time', () => {
    const tabs = [
      tab(1, { lastAccessed: NOW - 120 * MINUTE }),
      tab(2, { lastAccessed: NOW - 120 * MINUTE + 1 }),
    ];
    expect(pickIds(tabs)).toEqual([1]);
  });

  it.each([
    ['pinned', { pinned: true }],
    ['playing audio', { audible: true }],
    ['on a protected site', { url: 'https://app.mail.test/inbox' }],
    ['in view in its window', { active: true }],
    ['already asleep', { discarded: true }],
    ['still loading', { isLoading: true }],
    ['marked to be kept awake', { autoDiscardable: false }],
    ['incognito', { incognito: true }],
    ['a Chrome page', { url: 'chrome://settings/' }],
    ['without a known address', { url: '' }],
    ['without a known last use', { lastAccessed: undefined }],
  ])('never picks a tab that is %s', (_name, change) => {
    expect(pickIds([tab(1, change), tab(2)])).toEqual([2]);
  });

  it('leaves both halves of a split view awake while one of them is in use', () => {
    const tabs = [
      tab(1, { active: true, splitViewId: 7 }),
      tab(2, { splitViewId: 7 }),
      tab(3, { splitViewId: 8 }),
      tab(4, { active: true }),
      tab(5),
    ];
    expect(pickIds(tabs)).toEqual([3, 5]);
  });
});

describe('pickTabsToSleepInRun', () => {
  const run: AutopilotRules = {
    ...RULES,
    maxTabs: 30,
    staleAfterMs: 7 * DAY,
    parksTabs: true,
    groupsTabs: false,
  };
  const old = tab(1, { lastAccessed: NOW - 8 * DAY });

  it('picks nothing unless the user chose sleeping', () => {
    const { sleepAfterMs: _, ...parkingOnly } = run;
    expect(pickTabsToSleepInRun([tab(2)], parkingOnly, NOW)).toEqual([]);
  });

  // It may still be open because its page is asking "Leave site?", so it must not lose its text.
  it('leaves out tabs that the same run parks', () => {
    expect(pickTabsToSleepInRun([old, tab(2)], run, NOW).map(({ id }) => id)).toEqual([2]);
  });

  it('sleeps old tabs too when parking is off', () => {
    const picked = pickTabsToSleepInRun([old, tab(2)], { ...run, parksTabs: false }, NOW);
    expect(picked.map(({ id }) => id)).toEqual([1, 2]);
  });
});
