import { describe, expect, it } from 'vitest';
import type { OpenTab } from '../../open-tabs/open-tab';
import { sleepTabs, type SleepingApi } from './sleep-tabs';

const NOW = Date.UTC(2026, 9, 6, 12);
const HOUR = 60 * 60_000;
const RULES = { protectedSites: ['mail.test'], sleepAfterMs: 2 * HOUR };

const urlOf = (id: number) => `https://example.com/${id}`;

function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: urlOf(id),
    title: `Page ${id}`,
    lastAccessed: NOW - 3 * HOUR,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

/** Chrome with these tabs. Sleeping gives a tab a new id, as Chrome 158 does. */
function setUp(tabs: OpenTab[]) {
  let open = tabs;
  const change = (id: number, edit: Partial<OpenTab>) => {
    open = open.map((each) => (each.id === id ? { ...each, ...edit } : each));
  };
  const api: SleepingApi = {
    loadRules: async () => RULES,
    readTabs: async () => open,
    async discard(id) {
      change(id, { id: id + 1000, discarded: true });
      return true;
    },
  };
  const asleep = () => open.filter(({ discarded }) => discarded).map(({ url }) => url);
  return { api, change, asleep };
}

const failToLoad = async () => {
  throw new Error('Damaged settings');
};

describe('sleepTabs', () => {
  it('puts the tabs to sleep, and says which', async () => {
    const { api, asleep } = setUp([tab(1), tab(2), tab(3)]);
    expect(await sleepTabs([1, 2], api, NOW)).toEqual({
      slept: [
        { url: urlOf(1), title: 'Page 1' },
        { url: urlOf(2), title: 'Page 2' },
      ],
      leftAwake: 0,
    });
    expect(asleep()).toEqual([urlOf(1), urlOf(2)]);
  });

  it.each([
    ['came into view', { active: true }],
    ['was used', { lastAccessed: NOW + 1 }],
    ['was pinned', { pinned: true }],
    ['started playing', { audible: true }],
    ['moved to a protected site', { url: 'https://mail.test/' }],
  ])('checks each tab right before, and skips one that %s meanwhile', async (_name, edit) => {
    const { api, change, asleep } = setUp([tab(1), tab(2)]);
    const discard: SleepingApi['discard'] = async (id) => {
      const isDone = await api.discard(id);
      change(2, edit);
      return isDone;
    };
    expect(await sleepTabs([1, 2], { ...api, discard }, NOW)).toMatchObject({ leftAwake: 1 });
    expect(asleep()).toEqual([urlOf(1)]);
  });

  it('carries on when Chrome refuses a tab or it has gone', async () => {
    const { api, asleep } = setUp([tab(1), tab(2), tab(3)]);
    const discard: SleepingApi['discard'] = async (id) => {
      if (id === 1) throw new Error('Cannot discard tab with id: 1.');
      return id === 2 ? false : api.discard(id);
    };
    expect(await sleepTabs([1, 2, 99, 3], { ...api, discard }, NOW)).toEqual({
      slept: [{ url: urlOf(3), title: 'Page 3' }],
      leftAwake: 3,
    });
    expect(asleep()).toEqual([urlOf(3)]);
  });

  it('stops when the user turns sleeping off half way', async () => {
    const { api, asleep } = setUp([tab(1), tab(2)]);
    const loadRules = async () => (asleep().length === 0 ? RULES : undefined);
    expect(await sleepTabs([1, 2], { ...api, loadRules }, NOW)).toMatchObject({ leftAwake: 1 });
    expect(asleep()).toEqual([urlOf(1)]);
  });

  it('puts nothing to sleep when the settings cannot be read', async () => {
    const { api, asleep } = setUp([tab(1)]);
    await expect(sleepTabs([1], { ...api, loadRules: failToLoad }, NOW)).rejects.toThrow(
      'Damaged settings',
    );
    expect(asleep()).toEqual([]);
  });
});
