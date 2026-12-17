import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { OpenTab } from '../open-tabs/open-tab';
import { createOverBudgetNudge } from './over-budget-nudge';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const SETTINGS = { maxTabs: 3, maxTopics: 2, protectedSites: ['mail.test'], nudges: true };

function tab(overrides: Partial<OpenTab> & { id: number }): OpenTab {
  return {
    url: `https://example.com/${overrides.id}`,
    title: '',
    lastAccessed: NOW - overrides.id * HOUR,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    windowId: 1,
    ...overrides,
  };
}

/** Tabs 1, 2, 3… where tab 1 is the newest and is in view. */
function openTabs(count: number): OpenTab[] {
  return Array.from({ length: count }, (_, i) => tab({ id: i + 1, active: i === 0 }));
}

function setUp() {
  const saved = { quietUntil: fakeSavedValue(), offeredCount: fakeSavedValue() };
  return { saved, nudge: createOverBudgetNudge(saved) };
}

describe('over-budget nudge: when it shows', () => {
  it('offers to park just enough of the oldest tabs', async () => {
    const { nudge } = setUp();
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW)).toEqual({
      over: 2,
      topicsOver: 0,
      parkIds: [5, 4],
    });
  });

  it('offers whole topics, the longest unseen first, when over the topic budget', async () => {
    const tabs = [
      tab({ id: 1, topic: 'Work' }),
      tab({ id: 2, topic: 'Trip' }),
      tab({ id: 3, topic: 'Cats' }),
    ];
    expect(await setUp().nudge.offer(tabs, SETTINGS, NOW)).toEqual({
      over: 0,
      topicsOver: 1,
      parkIds: [3],
    });
  });

  it('stays quiet at exactly the budget', async () => {
    expect(await setUp().nudge.offer(openTabs(3), SETTINGS, NOW)).toBeUndefined();
  });

  it('stays quiet when nudges are off', async () => {
    const off = { ...SETTINGS, nudges: false };
    expect(await setUp().nudge.offer(openTabs(5), off, NOW)).toBeUndefined();
  });

  it('never offers protected, private, blank or in-view tabs', async () => {
    const tabs = [
      tab({ id: 1, active: true }),
      tab({ id: 2, active: true, windowId: 2 }),
      tab({ id: 3, pinned: true }),
      tab({ id: 4, audible: true }),
      tab({ id: 5, url: 'https://mail.test/inbox' }),
      tab({ id: 6, incognito: true }),
      tab({ id: 7, url: 'chrome://newtab/' }),
      tab({ id: 8, url: '' }),
      tab({ id: 9 }),
    ];
    expect(await setUp().nudge.offer(tabs, SETTINGS, NOW)).toEqual({
      over: 6,
      topicsOver: 0,
      parkIds: [9],
    });
  });

  it('never offers the other half of a split view that is in use', async () => {
    const [inUse, ...others] = openTabs(5);
    const tabs = [
      { ...inUse!, splitViewId: 7 },
      ...others.map((each) => (each.id === 5 ? { ...each, splitViewId: 7 } : each)),
    ];
    expect(await setUp().nudge.offer(tabs, SETTINGS, NOW)).toMatchObject({ parkIds: [4, 3] });
  });

  it('stays quiet when there is nothing it could park', async () => {
    const tabs = openTabs(5).map((each) => ({ ...each, pinned: true }));
    expect(await setUp().nudge.offer(tabs, SETTINGS, NOW)).toBeUndefined();
  });
});

describe('over-budget nudge: not nagging', () => {
  it('waits four hours before showing again, however many tabs are opened', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(4), SETTINGS, NOW);
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW + MINUTE)).toBeUndefined();
    expect(await nudge.offer(openTabs(9), SETTINGS, NOW + 4 * HOUR - 1)).toBeUndefined();
    expect(await nudge.offer(openTabs(9), SETTINGS, NOW + 4 * HOUR)).toBeDefined();
  });

  it('waits a day after being dismissed, even across a restart', async () => {
    const { nudge, saved } = setUp();
    await nudge.offer(openTabs(4), SETTINGS, NOW);
    await nudge.dismiss(NOW + MINUTE);
    const restarted = createOverBudgetNudge(saved);
    const aDayLater = NOW + MINUTE + 24 * HOUR;
    expect(await restarted.offer(openTabs(5), SETTINGS, aDayLater - 1)).toBeUndefined();
    expect(await restarted.offer(openTabs(5), SETTINGS, aDayLater)).toBeDefined();
  });

  it.each(['soon', NOW + 25 * HOUR, Number.NaN])(
    'is not silenced by a damaged or impossible saved time (%j)',
    async (quietUntil) => {
      const nudge = createOverBudgetNudge({
        quietUntil: fakeSavedValue(quietUntil),
        offeredCount: fakeSavedValue(),
      });
      expect(await nudge.offer(openTabs(5), SETTINGS, NOW)).toBeDefined();
    },
  );
});

describe('over-budget nudge: accepting', () => {
  it('gives the tabs to park, once', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(5), SETTINGS, NOW);
    const accepted = { offered: 2, parkIds: [5, 4] };
    expect(await nudge.accept(openTabs(5), SETTINGS, NOW + MINUTE)).toEqual(accepted);
    expect(await nudge.accept(openTabs(5), SETTINGS, NOW + MINUTE)).toBeUndefined();
  });

  it('picks the oldest tabs again, but never more than were offered', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(5), SETTINGS, NOW);
    // Tab 5 has been looked at since, and more tabs are open.
    const changed = openTabs(8).map((each) =>
      each.id === 5 ? { ...each, lastAccessed: NOW } : each,
    );
    const accepted = { offered: 2, parkIds: [8, 7] };
    expect(await nudge.accept(changed, SETTINGS, NOW + MINUTE)).toEqual(accepted);
  });

  it('picks fewer when the user has closed some tabs since', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(6), SETTINGS, NOW);
    const accepted = { offered: 3, parkIds: [4] };
    expect(await nudge.accept(openTabs(4), SETTINGS, NOW + MINUTE)).toEqual(accepted);
  });

  it('never picks a tab that has become protected or is now in view', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(5), SETTINGS, NOW);
    const changed = openTabs(5).map((each) => ({
      ...each,
      pinned: each.id === 5,
      active: each.id === 4,
    }));
    const accepted = { offered: 2, parkIds: [3, 2] };
    expect(await nudge.accept(changed, SETTINGS, NOW + MINUTE)).toEqual(accepted);
  });
});

describe('over-budget nudge: after the user brings many tabs back', () => {
  it('stays quiet for 4 hours', async () => {
    const { nudge } = setUp();
    await nudge.stayQuiet(NOW);
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW + 4 * HOUR - 1)).toBeUndefined();
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW + 4 * HOUR)).toBeDefined();
  });

  it('does not cut short the day of quiet after a dismissal', async () => {
    const { nudge } = setUp();
    await nudge.dismiss(NOW);
    await nudge.stayQuiet(NOW + HOUR);
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW + 24 * HOUR - 1)).toBeUndefined();
  });
});
