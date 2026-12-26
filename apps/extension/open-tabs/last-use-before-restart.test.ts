import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createLastUseBeforeRestart } from './last-use-before-restart';
import type { OpenTab } from './open-tab';

const FRIDAY = Date.UTC(2026, 11, 18, 17);
const HOUR = 60 * 60_000;
const MONDAY = FRIDAY + 64 * HOUR;

function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    lastAccessed: FRIDAY - HOUR,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

/** Chrome gives restored tabs new ids, and says they were all used when it started. */
const restored = (id: number, change: Partial<OpenTab> = {}) =>
  tab(id, { id: id + 100, lastAccessed: MONDAY + 2000, ...change });

const inMemory = (stored?: unknown) => ({
  ...fakeSavedValue(stored),
  inTurn: <T>(change: () => Promise<T>) => change(),
});

function browser(kept = fakeSavedValue()) {
  return { kept, uses: createLastUseBeforeRestart(kept, inMemory()) };
}

const times = (tabs: OpenTab[]) => tabs.map(({ lastAccessed }) => lastAccessed);

describe('createLastUseBeforeRestart', () => {
  it('counts the time Chrome was closed, even once other tabs have been noted', async () => {
    const friday = browser();
    await friday.uses.save([tab(1), tab(2, { active: true })], FRIDAY);
    const monday = browser(friday.kept);
    await monday.uses.save([restored(3)], MONDAY);
    await monday.uses.started(MONDAY);
    await monday.uses.save([restored(3)], MONDAY + 1000);
    expect(times(await monday.uses.apply([restored(1), restored(2)]))).toEqual([
      FRIDAY - HOUR,
      FRIDAY,
    ]);
  });

  it('leaves tabs used or opened since the start as they are', async () => {
    const friday = browser();
    await friday.uses.save([tab(1)], FRIDAY);
    const monday = browser(friday.kept);
    await monday.uses.started(MONDAY);
    const later = restored(1, { lastAccessed: MONDAY + HOUR });
    const unknown = restored(9);
    expect(await monday.uses.apply([later, unknown])).toEqual([later, unknown]);
  });

  it('changes nothing when only the extension restarted', async () => {
    const friday = browser();
    await friday.uses.save([tab(1)], FRIDAY);
    const reloaded = browser(friday.kept);
    await reloaded.uses.save([tab(1)], MONDAY);
    expect(await reloaded.uses.apply([restored(1)])).toEqual([restored(1)]);
  });

  it('uses the latest time when a page was open twice', async () => {
    const friday = browser();
    await friday.uses.save([tab(1), tab(2, { url: tab(1).url, lastAccessed: FRIDAY })], FRIDAY);
    const monday = browser(friday.kept);
    await monday.uses.started(MONDAY);
    expect(times(await monday.uses.apply([restored(1)]))).toEqual([FRIDAY]);
  });

  it('never saves incognito tabs, and forgets tabs that have closed', async () => {
    const { kept, uses } = browser();
    await uses.save([tab(1), tab(2, { incognito: true })], FRIDAY);
    expect(JSON.stringify(await kept.get())).not.toContain('/2');
    await uses.save([tab(3)], FRIDAY);
    expect(JSON.stringify(await kept.get())).not.toContain('/1');
  });

  it('ignores damaged times', async () => {
    const { uses } = browser(fakeSavedValue([['https://example.com/1', 'friday'], 7, null]));
    await uses.started(MONDAY);
    expect(await uses.apply([restored(1)])).toEqual([restored(1)]);
  });
});
