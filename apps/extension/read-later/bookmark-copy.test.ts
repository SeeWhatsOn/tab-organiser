import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import { createBookmarkCopy } from './bookmark-copy';

const page = { url: 'https://example.com/a', title: 'A' };

function setUp(initial?: unknown) {
  let value = initial;
  const store: SavedValue = {
    get: async () => value,
    set: async (isOn) => {
      value = isOn;
    },
  };
  const saved: string[] = [];
  const copy = createBookmarkCopy(store, async (pages) => {
    saved.push(...pages.map(({ url }) => url));
  });
  return { copy, saved };
}

describe('createBookmarkCopy', () => {
  it.each([undefined, null, 'true', 1])('is off when the saved value is %j', async (stored) => {
    const { copy, saved } = setUp(stored);
    expect(await copy.isOn()).toBe(false);
    expect(await copy.copyIfOn([page])).toBe(false);
    expect(saved).toEqual([]);
  });

  it('copies pages to bookmarks once turned on', async () => {
    const { copy, saved } = setUp();
    await copy.turn(true);
    expect(await copy.copyIfOn([page])).toBe(true);
    expect(saved).toEqual([page.url]);
  });

  it('stops copying when turned off again', async () => {
    const { copy, saved } = setUp(true);
    await copy.turn(false);
    expect(await copy.copyIfOn([page])).toBe(false);
    expect(saved).toEqual([]);
  });
});
