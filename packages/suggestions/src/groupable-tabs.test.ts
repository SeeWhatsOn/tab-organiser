import { describe, expect, it } from 'vitest';
import { keepGroupable } from './groupable-tabs';

const tab = { id: 1, url: 'https://example.com/1', title: 'One', pinned: false, audible: false };
const japan = { name: 'Japan', reason: '', tabIds: [1] };

describe('keepGroupable with one tab', () => {
  it('lets it join an open group with the same name in its window', () => {
    const open = [{ name: ' japan ', windowId: 7 }];
    expect(keepGroupable([japan], [{ ...tab, windowId: 7 }], open)).toEqual([
      { ...japan, windowId: 7 },
    ]);
  });

  it('makes no group for it when the open group is in another window, or there is none', () => {
    const open = [{ name: 'Japan', windowId: 8 }];
    expect(keepGroupable([japan], [{ ...tab, windowId: 7 }], open)).toEqual([]);
    expect(keepGroupable([japan], [{ ...tab, windowId: 7 }])).toEqual([]);
  });
});
