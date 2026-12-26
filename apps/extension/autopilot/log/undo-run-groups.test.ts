import { describe, expect, it } from 'vitest';
import type { LoggedPage, LoggedRun } from './activity-log';
import { leftToUndo, undoGroups, undoSaves, type UndoGroupsApi } from './undo-run';

const NOW = Date.UTC(2026, 11, 26, 12);
const urlOf = (id: number) => `https://example.com/${id}`;
const page = (
  action: 'group' | 'save' | 'park' | 'sleep',
  id: number,
  change: Partial<LoggedPage> = {},
): LoggedPage => ({ action, url: urlOf(id), title: `Page ${id}`, group: 'Japan', ...change });
const run = (pages: LoggedPage[]): LoggedRun => ({ at: NOW, pages });

function fakeChrome(open: { id: number; url: string; groupTitle?: string }[]) {
  const ungrouped: number[] = [];
  const reopened: { group: string; urls: string[]; sessionId?: string }[] = [];
  const api: UndoGroupsApi = {
    readTabs: async () => open,
    ungroup: async (ids) => void ungrouped.push(...ids),
    reopen: async (urls, group, sessionId) => {
      reopened.push({ urls, group, sessionId });
      return urls.filter((url) => url !== urlOf(13));
    },
  };
  return { api, ungrouped, reopened };
}

describe('undoing a run that grouped tabs', () => {
  it('ungroups only the tabs still in that group, and says how many had gone', async () => {
    const { api, ungrouped } = fakeChrome([
      { id: 1, url: urlOf(1), groupTitle: 'Japan' },
      { id: 2, url: urlOf(2), groupTitle: 'Moved here' },
      { id: 3, url: urlOf(3), groupTitle: 'Japan' },
    ]);
    const pages = [page('group', 1), page('group', 2), page('group', 9)];
    const result = await undoGroups(run(pages), api);
    expect(ungrouped).toEqual([1]);
    // All are undone, as there is nothing more that undo can do for the others.
    expect(result).toEqual({ undone: pages, ungrouped: 1, gone: 2 });
  });
});

describe('undoing a run that saved groups', () => {
  it('opens each group again, without the pages that are open already', async () => {
    const { api, reopened } = fakeChrome([{ id: 1, url: urlOf(1) }]);
    const inTrip = { sessionId: 'trip' };
    const inTax = { sessionId: 'tax', group: 'Tax' };
    const { undone, opened, failed } = await undoSaves(
      run([page('save', 1, inTrip), page('save', 2, inTrip), page('save', 13, inTax)]),
      api,
    );
    expect(reopened).toEqual([
      { urls: [urlOf(2)], group: 'Japan', sessionId: 'trip' },
      { urls: [urlOf(13)], group: 'Tax', sessionId: 'tax' },
    ]);
    expect({ opened, failed }).toEqual({ opened: 1, failed: 1 });
    // The page that would not open can be tried again.
    expect(undone.map(({ url }) => url)).toEqual([urlOf(1), urlOf(2)]);
  });
});

describe('leftToUndo', () => {
  it('leaves out what was undone, sleeping tabs, and parked tabs that have gone', () => {
    const pages = [
      page('group', 1, { isUndone: true }),
      page('group', 2),
      page('save', 3),
      page('sleep', 4),
      page('park', 5),
      page('park', 6),
    ];
    const parked = [{ url: urlOf(5), title: 'Page 5', parkedAt: NOW }];
    expect(leftToUndo(run(pages), parked).map(({ url }) => url)).toEqual([2, 3, 5].map(urlOf));
  });
});
