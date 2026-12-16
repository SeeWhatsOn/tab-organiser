import { describe, expect, it } from 'vitest';
import {
  createLastClose,
  type ClosedTab,
  type CloseOutcome,
  type LastCloseStore,
} from './last-close';

function tab(id: number, place: Partial<ClosedTab> = {}): ClosedTab {
  return {
    id,
    url: `https://example.com/${id}`,
    windowId: 1,
    index: id,
    incognito: false,
    ...place,
  };
}

function fakeStore(initial?: unknown) {
  let value = initial;
  const store: LastCloseStore = {
    get: async () => value,
    set: async (next) => {
      // Copy through JSON, as chrome.storage does.
      value = JSON.parse(JSON.stringify(next));
    },
  };
  return store;
}

const closes = async (): Promise<CloseOutcome> => 'closed';
const opens = async () => undefined;
const noneOpen = new Set<number>();

describe('closing', () => {
  it('remembers a batch, even for a popup opened later', async () => {
    const store = fakeStore();
    await createLastClose(store).close([tab(1), tab(2)], closes);
    expect(await createLastClose(store).list(noneOpen)).toEqual([tab(1), tab(2)]);
  });

  it('remembers only the most recent close', async () => {
    const lastClose = createLastClose(fakeStore());
    await lastClose.close([tab(1), tab(2)], closes);
    await lastClose.close([tab(3)], closes);
    expect(await lastClose.list(noneOpen)).toEqual([tab(3)]);
  });

  it('saves the tabs before the first one closes, in case the popup goes away', async () => {
    const store = fakeStore();
    let savedAtClose: unknown;
    await createLastClose(store).close([tab(1)], async () => {
      savedAtClose = await store.get();
      return 'closed';
    });
    expect(savedAtClose).toEqual([tab(1)]);
  });

  it('closes nothing when the tabs cannot be saved', async () => {
    const closed: number[] = [];
    const lastClose = createLastClose({
      get: async () => undefined,
      set: async () => {
        throw new Error('Storage is full');
      },
    });
    const result = lastClose.close([tab(1)], async ({ id }) => {
      closed.push(id);
      return 'closed';
    });
    await expect(result).rejects.toThrow('Storage is full');
    expect(closed).toEqual([]);
  });

  it('carries on when some tabs fail, and remembers only those that may have closed', async () => {
    const lastClose = createLastClose(fakeStore());
    const counts = await lastClose.close([tab(1), tab(2), tab(3), tab(4)], async ({ id }) => {
      if (id === 1) throw new Error('No tab with id: 1');
      if (id === 2) return 'protected';
      return id === 3 ? 'waiting' : 'closed';
    });
    expect(counts).toEqual({ closed: 1, protected: 1, waiting: 1, failed: 1 });
    expect(await lastClose.list(noneOpen)).toEqual([tab(3), tab(4)]);
  });

  it('keeps the earlier close when no tab closes', async () => {
    const lastClose = createLastClose(fakeStore());
    await lastClose.close([tab(1)], closes);
    await lastClose.close([tab(2)], async () => 'protected');
    expect(await lastClose.list(noneOpen)).toEqual([tab(1)]);
  });

  it('runs two quick closes one after the other', async () => {
    const lastClose = createLastClose(fakeStore());
    await Promise.all([
      lastClose.close([tab(1)], closes),
      lastClose.close([tab(2)], async () => 'protected'),
    ]);
    expect(await lastClose.list(noneOpen)).toEqual([tab(1)]);
  });
});

describe('undo', () => {
  it('reopens from left to right in each window, then has nothing left to undo', async () => {
    const lastClose = createLastClose(fakeStore());
    const left = tab(8, { index: 0 });
    const right = tab(5, { index: 9 });
    const otherWindow = tab(6, { windowId: 2, index: 4 });
    await lastClose.close([right, otherWindow, left], closes);

    const reopened: ClosedTab[] = [];
    const counts = await lastClose.undo(noneOpen, async (closed) => {
      reopened.push(closed);
    });
    expect(reopened).toEqual([left, right, otherWindow]);
    expect(counts).toEqual({ reopened: 3, failed: 0 });
    expect(await lastClose.list(noneOpen)).toEqual([]);
  });

  it('does not reopen a tab that never closed', async () => {
    const lastClose = createLastClose(fakeStore());
    await lastClose.close([tab(1), tab(2)], closes);
    const stillOpen = new Set([2]);
    expect(await lastClose.list(stillOpen)).toEqual([tab(1)]);
    expect(await lastClose.undo(stillOpen, opens)).toEqual({ reopened: 1, failed: 0 });
  });

  it('keeps tabs that could not be reopened, so undo can be tried again', async () => {
    const lastClose = createLastClose(fakeStore());
    await lastClose.close([tab(1), tab(2)], closes);
    const counts = await lastClose.undo(noneOpen, async ({ id }) => {
      if (id === 1) throw new Error('Blocked address');
    });
    expect(counts).toEqual({ reopened: 1, failed: 1 });
    expect(await lastClose.list(noneOpen)).toEqual([tab(1)]);
  });

  it('forgets each tab as it reopens, so an interrupted undo makes no copies', async () => {
    const store = fakeStore();
    const lastClose = createLastClose(store);
    await lastClose.close([tab(1), tab(2)], closes);
    let savedAtSecond: unknown;
    await lastClose.undo(noneOpen, async ({ id }) => {
      if (id === 2) savedAtSecond = await store.get();
    });
    expect(savedAtSecond).toEqual([tab(2)]);
  });
});

describe('stored data', () => {
  it.each([undefined, null, 'text', { id: 1 }])('reads %j as nothing to undo', async (stored) => {
    expect(await createLastClose(fakeStore(stored)).list(noneOpen)).toEqual([]);
  });

  it('skips damaged entries and keeps good ones', async () => {
    const stored = [null, { id: 1 }, { ...tab(2), url: 'not a url' }, tab(3)];
    expect(await createLastClose(fakeStore(stored)).list(noneOpen)).toEqual([tab(3)]);
  });
});
