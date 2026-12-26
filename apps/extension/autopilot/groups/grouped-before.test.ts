import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../../saved-values/fake-saved-value';
import { createGroupedTabs } from './grouped-before';

function setUp(stored?: unknown) {
  return createGroupedTabs({
    ...fakeSavedValue(stored),
    inTurn: <T>(change: () => Promise<T>) => change(),
  });
}

describe('createGroupedTabs', () => {
  it('keeps the latest task of each tab it grouped', async () => {
    const grouped = setUp();
    await grouped.add([
      [1, 'Japan'],
      [2, 'Japan'],
    ]);
    await grouped.add([[2, 'Tax']]);
    expect(await grouped.list()).toEqual([
      [1, 'Japan'],
      [2, 'Tax'],
    ]);
  });

  it('follows a tab whose id changes when it goes to sleep', async () => {
    const grouped = setUp([[1, 'Japan']]);
    await grouped.replaceTabId(1, 9);
    await grouped.replaceTabId(5, 6);
    expect(await grouped.list()).toEqual([[9, 'Japan']]);
  });

  it('ignores damaged entries', async () => {
    expect(await setUp([[1, 'Japan'], [2], 'x', null]).list()).toEqual([[1, 'Japan']]);
    expect(await setUp('damaged').list()).toEqual([]);
  });
});
