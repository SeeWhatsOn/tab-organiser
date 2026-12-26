import { describe, expect, it } from 'vitest';
import type { LoggedPage } from '../log/activity-log';
import { findGroupedAndSaved } from './find-grouped-and-saved';

const NOW = Date.UTC(2026, 11, 26, 12);
const url = 'https://example.com/1';
const grouped: LoggedPage = { action: 'group', url, title: 'One', group: 'Japan' };
const saved: LoggedPage = { ...grouped, action: 'save' };
const trip = { id: 'trip', savedAt: NOW, pages: [{ url }] };

describe('findGroupedAndSaved', () => {
  it('finds a tab that joined a group whose name differs only in case', () => {
    const tabs = [{ url, groupTitle: 'japan' }];
    expect(findGroupedAndSaved(NOW, [grouped], tabs, [])).toEqual([grouped]);
  });

  it('leaves out a tab that was never grouped', () => {
    expect(findGroupedAndSaved(NOW, [grouped], [{ url }], [])).toEqual([]);
    expect(findGroupedAndSaved(NOW, [grouped], [], [])).toEqual([]);
  });

  it('finds a page that was saved and closed, with its session', () => {
    expect(findGroupedAndSaved(NOW, [saved], [], [trip])).toEqual([
      { ...saved, sessionId: 'trip' },
    ]);
  });

  it('leaves out a page that is still open, or was saved at another time', () => {
    expect(findGroupedAndSaved(NOW, [saved], [{ url }], [trip])).toEqual([]);
    expect(findGroupedAndSaved(NOW, [saved], [], [{ ...trip, savedAt: NOW - 1 }])).toEqual([]);
  });
});
