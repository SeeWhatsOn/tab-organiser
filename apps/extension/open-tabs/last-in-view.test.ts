import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createLastInView } from './last-in-view';
import type { OpenTab } from './open-tab';

const NOW = Date.UTC(2026, 9, 6, 12);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** A tab that became active 3 hours ago, which is all that Chrome remembers. */
function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    lastAccessed: NOW - 3 * HOUR,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

function setUp(stored?: unknown) {
  const store = {
    ...fakeSavedValue(stored),
    inTurn: async <T>(change: () => Promise<T>) => change(),
  };
  return { store, lastInView: createLastInView(store) };
}

const reading = [tab(1, { active: true }), tab(2)];
const left = [tab(1), tab(2, { active: true })];

async function lastUses(
  lastInView: ReturnType<typeof createLastInView>,
  tabs: OpenTab[],
  now: number,
) {
  return (await lastInView.apply(tabs, now)).map(({ lastAccessed }) => lastAccessed);
}

describe('createLastInView', () => {
  it('counts a tab as used until the user left it, even after a restart of the service worker', async () => {
    const { store, lastInView } = setUp();
    await lastInView.note(reading, NOW);
    await lastInView.note(left, NOW + HOUR);
    const restarted = createLastInView(store);
    expect((await lastUses(restarted, left, NOW + 2 * HOUR))[0]).toBe(NOW + HOUR);
  });

  it('counts a tab left this moment as used now, before that has been noted', async () => {
    const { lastInView } = setUp();
    await lastInView.note(reading, NOW);
    expect((await lastUses(lastInView, left, NOW + MINUTE))[0]).toBe(NOW + MINUTE);
  });

  it('counts both halves of a split view as in view', async () => {
    const { lastInView } = setUp();
    const split = [tab(1, { active: true, splitViewId: 7 }), tab(2, { splitViewId: 7 }), tab(3)];
    const away = [tab(1, { splitViewId: 7 }), tab(2, { splitViewId: 7 }), tab(3, { active: true })];
    await lastInView.note(split, NOW);
    await lastInView.note(away, NOW + HOUR);
    const [first, second] = await lastUses(lastInView, away, NOW + 2 * HOUR);
    expect([first, second]).toEqual([NOW + HOUR, NOW + HOUR]);
  });

  it('leaves other tabs, and a later time from Chrome, as they are', async () => {
    const { lastInView } = setUp();
    await lastInView.note(reading, NOW);
    await lastInView.note(left, NOW + MINUTE);
    const later = [tab(1, { lastAccessed: NOW + HOUR }), tab(2, { active: true }), tab(3)];
    expect(await lastInView.apply(later, NOW + 2 * HOUR)).toEqual(later);
  });

  it('follows a tab whose id changes when it goes to sleep', async () => {
    const { lastInView } = setUp();
    await lastInView.note(reading, NOW);
    await lastInView.note(left, NOW + MINUTE);
    await lastInView.replaceTabId(1, 100);
    const asleep = [tab(100), tab(2, { active: true })];
    expect((await lastUses(lastInView, asleep, NOW + HOUR))[0]).toBe(NOW + MINUTE);
  });

  it('forgets tabs that have closed', async () => {
    const { store, lastInView } = setUp();
    await lastInView.note(reading, NOW);
    await lastInView.note([tab(2, { active: true })], NOW + MINUTE);
    expect(await store.get()).toEqual({ inView: [2], leftAt: [] });
  });

  it.each([null, 'text', { inView: 1, leftAt: [1, ['a', NOW]] }])(
    'reads damaged data as nothing noted: %j',
    async (stored) => {
      const { lastInView } = setUp(stored);
      expect(await lastInView.apply(left, NOW)).toEqual(left);
    },
  );
});
