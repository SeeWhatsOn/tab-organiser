import { describe, expect, it } from 'vitest';
import type { OpenPage } from '../park-list/park-list';
import type { SharedValue } from '../saved-values/saved-value';
import { createSessionList, type Session } from '../sessions/session-list';
import { endFocus, type EndFocusApi } from './end-focus';

const NOW = Date.UTC(2026, 9, 6, 12);

function page(id: number) {
  return { url: `https://example.com/${id}`, title: `Page ${id}` };
}

const work: Session = {
  id: 'work',
  name: 'Work',
  summary: '',
  createdAt: NOW,
  pages: [page(1), page(2)],
  focus: { startedAt: NOW },
};
const trip: Session = { ...work, id: 'trip', name: 'Trip', pages: [page(3)] };

function setUp() {
  let value: unknown = [work, trip];
  const store: SharedValue = {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  };
  const sessions = createSessionList(store, () => 'new');
  const events: string[] = [];
  const openPages: OpenPage[] = [];
  const blocked = new Set<string>();
  const api: EndFocusApi = {
    readOpenPages: async () => openPages,
    holdOff: async () => void events.push('hold off'),
    async open(urls) {
      const counts = { opened: 0, failed: 0 };
      for (const url of urls) {
        if (blocked.has(url)) counts.failed += 1;
        else {
          events.push(url);
          counts.opened += 1;
        }
      }
      return counts;
    },
  };
  const focusOf = async (id: string) =>
    (await sessions.list()).find((session) => session.id === id)?.focus;
  return { sessions, events, openPages, blocked, api, focusOf };
}

async function failToHoldOff(): Promise<void> {
  throw new Error('storage is broken');
}

describe('endFocus', () => {
  it('opens the pages of that focus, after telling nudges and Autopilot to hold off, and keeps the session', async () => {
    const { sessions, events, api, focusOf } = setUp();
    expect(await endFocus('work', sessions, api)).toEqual({ opened: 2, failed: 0 });
    expect(events).toEqual(['hold off', 'https://example.com/1', 'https://example.com/2']);
    expect(await focusOf('work')).toBeUndefined();
    expect(await focusOf('trip')).toEqual({ startedAt: NOW });
    expect((await sessions.list()).map(({ id }) => id)).toEqual(['work', 'trip']);
  });

  it('skips pages that are open already', async () => {
    const { sessions, events, openPages, api } = setUp();
    openPages.push({ id: 9, url: 'https://example.com/1' });
    await endFocus('work', sessions, api);
    expect(events).toEqual(['hold off', 'https://example.com/2']);
  });

  it('stays on when a page would not open, so a second click tries only that one', async () => {
    const { sessions, events, openPages, blocked, api, focusOf } = setUp();
    blocked.add('https://example.com/1');
    expect(await endFocus('work', sessions, api)).toEqual({ opened: 1, failed: 1 });
    expect(await focusOf('work')).toEqual({ startedAt: NOW });

    blocked.clear();
    openPages.push({ id: 9, url: 'https://example.com/2' });
    events.length = 0;
    expect(await endFocus('work', sessions, api)).toEqual({ opened: 1, failed: 0 });
    expect(events).toEqual(['hold off', 'https://example.com/1']);
    expect(await focusOf('work')).toBeUndefined();
  });

  it('still brings the pages back when holding off fails', async () => {
    const { sessions, api } = setUp();
    expect(await endFocus('work', sessions, { ...api, holdOff: failToHoldOff })).toEqual({
      opened: 2,
      failed: 0,
    });
  });
});
