import { describe, expect, it } from 'vitest';
import { createParkList, type ParkedTab } from '../park-list/park-list';
import type { OpenTab } from '../open-tabs/open-tab';
import { createActivityLog } from './log/activity-log';
import { splitByGroup } from './groups/pick-groups';
import { pickTabsToPark } from './pick-tabs-to-park';
import { pickTabsToSleepInRun } from './sleep/pick-tabs-to-sleep';
import { runAutopilot, settleCutOffRuns, type AutopilotRun } from './run-autopilot';
import { undoRun, whatIsLeft } from './log/undo-run';

const NOW = Date.UTC(2026, 9, 6, 12);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RULES = {
  maxTabs: 30,
  protectedSites: ['mail.test'],
  staleAfterMs: 7 * DAY,
  parksTabs: true,
  groupsTabs: false,
};

const urlOf = (id: number) => `https://example.com/${id}`;

function tab(id: number, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url: urlOf(id),
    title: `Page ${id}`,
    lastAccessed: NOW - 8 * DAY,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

const ids = (tabs: OpenTab[]) => tabs.map(({ id }) => id);

/** A list in memory, as a store with changes in turn. */
function fakeStore<T>(initial?: T) {
  let value: unknown = initial;
  return {
    get: async () => value,
    set: async (next: unknown) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: <R>(change: () => Promise<R>) => change(),
  };
}

function setUp(tabs: OpenTab[]) {
  const open = new Map(tabs.map((each) => [each.id, each]));
  const list = createParkList(fakeStore());
  const log = createActivityLog(fakeStore());
  const batches: number[][] = [];
  const run: AutopilotRun = {
    log,
    isAllowed: async () => true,
    loadRules: async () => RULES,
    readTabs: async () => [...open.values()],
    actions: [
      {
        kind: 'park',
        pick: pickTabsToPark,
        async perform(tabIds, at) {
          batches.push([...tabIds]);
          const entries = tabIds.flatMap((id): ParkedTab[] => {
            const found = open.get(id);
            open.delete(id);
            return found ? [{ url: found.url, title: found.title, parkedAt: at }] : [];
          });
          await list.change((current) => [...entries, ...current]);
          return { done: entries.map(({ url, title }) => ({ url, title })) };
        },
      },
    ],
  };
  return { run, log, list, open, batches };
}

const fail = async () => {
  throw new Error('storage is broken');
};

describe('pickTabsToPark', () => {
  const recent = NOW - 60 * MINUTE;

  it('picks stale tabs', () => {
    const tabs = [tab(1), tab(2, { lastAccessed: NOW - 6 * DAY })];
    expect(ids(pickTabsToPark(tabs, RULES, NOW))).toEqual([1]);
  });

  it('picks just enough of the longest unseen tabs to get back within budget', () => {
    const tabs = [1, 2, 3, 4].map((id) => tab(id, { lastAccessed: recent - id }));
    expect(ids(pickTabsToPark(tabs, { ...RULES, maxTabs: 2 }, NOW)).toSorted()).toEqual([3, 4]);
  });

  it('does not pick extra tabs when the stale ones are enough', () => {
    const tabs = [tab(1), tab(2), tab(3, { lastAccessed: recent })];
    expect(ids(pickTabsToPark(tabs, { ...RULES, maxTabs: 2 }, NOW))).toEqual([1, 2]);
  });

  it.each([
    ['pinned', { pinned: true }],
    ['playing audio', { audible: true }],
    ['on a protected site', { url: 'https://mail.test/inbox' }],
    ['in view in its window', { active: true }],
    ['incognito', { incognito: true }],
    ['a Chrome page', { url: 'chrome://settings/' }],
    ['without a known address', { url: '' }],
    ['used less than 10 minutes ago', { lastAccessed: NOW - 9 * MINUTE }],
    ['without a known last use', { lastAccessed: undefined }],
  ])('never picks a tab that is %s', (_name, change) => {
    const tabs = [tab(1, change), tab(2, { active: true }), tab(3, { lastAccessed: recent })];
    expect(ids(pickTabsToPark(tabs, { ...RULES, maxTabs: 1 }, NOW))).toEqual([3]);
  });

  it('never picks either half of a split view that is in use', () => {
    const tabs = [
      tab(1, { active: true, splitViewId: 7 }),
      tab(2, { splitViewId: 7 }),
      tab(3, { splitViewId: 8 }),
    ];
    expect(ids(pickTabsToPark(tabs, RULES, NOW))).toEqual([3]);
  });
});

describe('runAutopilot', () => {
  it('parks the picked tabs and logs them', async () => {
    const { run, log, list, open } = setUp([tab(1), tab(2, { active: true })]);
    await runAutopilot(NOW, run);
    expect([...open.keys()]).toEqual([2]);
    expect(await list.list([])).toEqual([{ url: urlOf(1), title: 'Page 1', parkedAt: NOW }]);
    expect(await log.list()).toEqual([
      { at: NOW, pages: [{ action: 'park', url: urlOf(1), title: 'Page 1' }] },
    ]);
  });

  it('logs nothing when there is nothing to do', async () => {
    const { run, log } = setUp([tab(1, { pinned: true })]);
    await runAutopilot(NOW, run);
    expect(await log.list()).toEqual([]);
  });

  it('does nothing if it was paused or turned off before acting', async () => {
    const { run, log, batches } = setUp([tab(1)]);
    await runAutopilot(NOW, { ...run, isAllowed: async () => false });
    expect(batches).toEqual([]);
    expect(await log.list()).toEqual([]);
    expect(await log.unfinished()).toEqual([]);
  });

  it('stops in the middle when paused, and logs what it had already done', async () => {
    const { run, log, batches, open } = setUp(Array.from({ length: 25 }, (_, id) => tab(id)));
    await runAutopilot(NOW, { ...run, isAllowed: async () => batches.length < 1 });
    expect(batches).toHaveLength(1);
    expect(open.size).toBe(15);
    expect((await log.list())[0]?.pages).toHaveLength(10);
  });

  it.each(['loadRules', 'readTabs', 'isAllowed'] as const)(
    'parks nothing and says why when %s fails',
    async (call) => {
      const { run, log, batches } = setUp([tab(1)]);
      await runAutopilot(NOW, { ...run, [call]: fail });
      expect(batches).toEqual([]);
      expect(await log.list()).toEqual([{ at: NOW, pages: [], problem: 'storage is broken' }]);
    },
  );

  it('parks nothing when the log cannot be saved, as the run could not be undone', async () => {
    const { run, batches } = setUp([tab(1)]);
    const log = createActivityLog({
      ...fakeStore(),
      set: async () => {
        throw new Error('quota exceeded');
      },
    });
    await expect(runAutopilot(NOW, { ...run, log })).rejects.toThrow('quota exceeded');
    expect(batches).toEqual([]);
  });

  it('logs a warning from an action that worked', async () => {
    const { run, log } = setUp([tab(1)]);
    const [park] = run.actions;
    const done = [{ url: urlOf(1), title: 'Page 1' }];
    const perform = async () => ({ done, problem: 'Not copied to bookmarks' });
    await runAutopilot(NOW, { ...run, actions: [{ ...park!, perform }] });
    expect(await log.list()).toMatchObject([
      { pages: [{ url: urlOf(1) }], problem: 'Not copied to bookmarks' },
    ]);
  });

  it('never splits a group between batches', async () => {
    const { run, batches } = setUp(
      Array.from({ length: 25 }, (_, id) => tab(id, { groupId: id < 23 ? 1 : 2 })),
    );
    const [park] = run.actions;
    await runAutopilot(NOW, { ...run, actions: [{ ...park!, split: splitByGroup }] });
    expect(batches.map((batch) => batch.length)).toEqual([23, 2]);
  });

  it('logs the groups and sessions that a cut-off run did make', async () => {
    const { log } = setUp([]);
    const page = { url: urlOf(1), title: 'Page 1' };
    await log.plan(NOW, [
      { ...page, action: 'save' },
      { ...page, action: 'group', group: 'Japan' },
    ]);
    const saved = { ...page, action: 'save' as const, group: 'Japan', sessionId: 'session-1' };
    await settleCutOffRuns(
      log,
      async () => [],
      async () => [],
      async (at) => (at === NOW ? [saved] : []),
    );
    expect((await log.list())[0]?.pages).toEqual([saved]);
  });

  it('logs the tabs that a cut-off run did park', async () => {
    const { log, list } = setUp([]);
    // Chrome stopped the service worker after one of two tabs was parked.
    await log.plan(NOW, [
      { action: 'park', url: urlOf(1), title: 'Page 1' },
      { action: 'park', url: urlOf(2), title: 'Page 2' },
    ]);
    await list.change(() => [
      { url: urlOf(1), title: 'Page 1', parkedAt: NOW },
      { url: urlOf(2), title: 'Page 2', parkedAt: NOW - DAY },
    ]);
    await settleCutOffRuns(
      log,
      () => list.list([]),
      async () => [],
    );
    expect((await log.list())[0]?.pages.map(({ url }) => url)).toEqual([urlOf(1)]);
  });

  it('logs the tabs that a cut-off run did put to sleep', async () => {
    const { log } = setUp([]);
    await log.plan(NOW, [
      { action: 'sleep', url: urlOf(1), title: 'Page 1' },
      { action: 'sleep', url: urlOf(2), title: 'Page 2' },
    ]);
    // Tab 3 was already asleep, and not because of this run.
    await settleCutOffRuns(
      log,
      async () => [],
      async () => [urlOf(1), urlOf(3)],
    );
    expect(await log.list()).toEqual([
      { at: NOW, pages: [{ action: 'sleep', url: urlOf(1), title: 'Page 1' }] },
    ]);
  });
});

/** A run that parks tab 1, which is stale, and puts tab 2 to sleep, which is only idle. */
async function runThatSleeps() {
  const all = setUp([tab(1), tab(2, { lastAccessed: NOW - 3 * 60 * MINUTE })]);
  const slept: number[][] = [];
  await runAutopilot(NOW, {
    ...all.run,
    loadRules: async () => ({ ...RULES, sleepAfterMs: 120 * MINUTE }),
    actions: [
      ...all.run.actions,
      {
        kind: 'sleep',
        pick: pickTabsToSleepInRun,
        async perform(tabIds) {
          slept.push(tabIds);
          return { done: tabIds.map((id) => ({ url: urlOf(id), title: `Page ${id}` })) };
        },
      },
    ],
  });
  return { ...all, slept };
}

const restoreAll = async (urls: string[]) => ({ opened: urls.length, failed: 0, stillListed: 0 });

describe('a run that also sleeps tabs', () => {
  it('parks first, then puts the other idle tabs to sleep, and logs which is which', async () => {
    const { batches, slept, log } = await runThatSleeps();
    expect(batches).toEqual([[1]]);
    expect(slept).toEqual([[2]]);
    expect((await log.list())[0]?.pages).toEqual([
      { action: 'park', url: urlOf(1), title: 'Page 1' },
      { action: 'sleep', url: urlOf(2), title: 'Page 2' },
    ]);
  });

  it('undoes the parking only, and does not call sleeping tabs gone', async () => {
    const { log, list } = await runThatSleeps();
    const [logged] = await log.list();
    expect(whatIsLeft(logged!, await list.list([]))).toEqual([urlOf(1)]);
    expect(await undoRun(logged!, () => list.list([]), restoreAll)).toMatchObject({
      opened: 1,
      gone: 0,
    });
  });
});

async function undoableRun(tabIds: number[]) {
  const all = setUp(tabIds.map((id) => tab(id)));
  await runAutopilot(NOW, all.run);
  const restored: string[] = [];
  const restore = async (urls: readonly string[]) => {
    restored.push(...urls);
    await all.list.change((tabs) => tabs.filter(({ url }) => !urls.includes(url)));
    return { opened: urls.length, failed: 0, stillListed: 0 };
  };
  const undo = async () => undoRun((await all.log.list())[0]!, () => all.list.list([]), restore);
  return { ...all, restored, undo };
}

describe('undoRun', () => {
  it('restores every tab the run parked', async () => {
    const { undo, restored } = await undoableRun([1, 2]);
    expect(await undo()).toEqual({ opened: 2, failed: 0, stillListed: 0, gone: 0 });
    expect(restored.toSorted()).toEqual([urlOf(1), urlOf(2)]);
  });

  it('restores what is left when some were already restored, removed or expired', async () => {
    const { undo, restored, list } = await undoableRun([1, 2, 3]);
    await list.remove(urlOf(2));
    expect(await undo()).toEqual({ opened: 2, failed: 0, stillListed: 0, gone: 1 });
    expect(restored).not.toContain(urlOf(2));
  });

  it('opens nothing the second time', async () => {
    const { undo, restored } = await undoableRun([1]);
    await undo();
    expect(await undo()).toMatchObject({ opened: 0, gone: 1 });
    expect(restored).toHaveLength(1);
  });

  it('leaves a page that was parked again later', async () => {
    const { undo, restored, list, log } = await undoableRun([1]);
    await list.change(() => [{ url: urlOf(1), title: 'Page 1', parkedAt: NOW + DAY }]);
    expect(whatIsLeft((await log.list())[0]!, await list.list([]))).toEqual([]);
    expect(await undo()).toMatchObject({ opened: 0, gone: 1 });
    expect(restored).toEqual([]);
  });
});
