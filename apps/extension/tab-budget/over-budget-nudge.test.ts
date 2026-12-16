import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from './fake-saved-value';
import type { OpenTab } from './open-tab';
import { createOverBudgetNudge } from './over-budget-nudge';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const SETTINGS = { maxTabs: 3, protectedSites: ['mail.test'], nudges: true };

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
  const saved = { quietUntil: fakeSavedValue(), offeredIds: fakeSavedValue() };
  return { saved, nudge: createOverBudgetNudge(saved) };
}

describe('over-budget nudge: when it shows', () => {
  it('offers to park just enough of the oldest tabs', async () => {
    const { nudge } = setUp();
    expect(await nudge.offer(openTabs(5), SETTINGS, NOW)).toEqual({ over: 2, parkIds: [5, 4] });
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
    expect(await setUp().nudge.offer(tabs, SETTINGS, NOW)).toEqual({ over: 6, parkIds: [9] });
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
        offeredIds: fakeSavedValue(),
      });
      expect(await nudge.offer(openTabs(5), SETTINGS, NOW)).toBeDefined();
    },
  );
});

describe('over-budget nudge: accepting', () => {
  it('gives the offered tabs to park, once', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(5), SETTINGS, NOW);
    expect(await nudge.accept(openTabs(5), SETTINGS, NOW + MINUTE)).toEqual([5, 4]);
    expect(await nudge.accept(openTabs(5), SETTINGS, NOW + MINUTE)).toEqual([]);
  });

  it('never parks more than was offered, even if more tabs were opened since', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(4), SETTINGS, NOW);
    expect(await nudge.accept(openTabs(8), SETTINGS, NOW + MINUTE)).toEqual([4]);
    await nudge.offer(openTabs(5), SETTINGS, NOW + 5 * HOUR);
    const withNewer = [...openTabs(5), tab({ id: 20, lastAccessed: NOW + HOUR })];
    expect(await nudge.accept(withNewer, SETTINGS, NOW + 5 * HOUR)).toEqual([5, 4]);
  });

  it('leaves out a tab that was closed, pinned or looked at since', async () => {
    const { nudge } = setUp();
    await nudge.offer(openTabs(6), SETTINGS, NOW);
    const changed = openTabs(5).map((each) => (each.id === 5 ? { ...each, pinned: true } : each));
    expect(await nudge.accept(changed, SETTINGS, NOW + MINUTE)).toEqual([4]);
  });
});
