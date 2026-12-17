import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createClosingTabs } from './closing-tabs';

function setUp() {
  let counted = 0;
  const closing = createClosingTabs(
    { ...fakeSavedValue(), inTurn: (change) => change() },
    async (count) => {
      counted += count;
    },
  );
  /** Settles with these tabs open, of which some are still being parked. */
  const settle = (open: number[], stillClosing: number[] = []) =>
    closing.settle(async () => ({ open, stillClosing }));
  return { closing, settle, counted: () => counted };
}

describe('closing tabs', () => {
  it('counts a tab once it has closed, and only once', async () => {
    const { closing, settle, counted } = setUp();
    await closing.add([1, 2]);
    await settle([2, 9], [2]);
    expect(counted()).toBe(1);
    await settle([9]);
    await settle([9]);
    expect(counted()).toBe(2);
  });

  it('does not count a tab that stayed open, even if it is closed later', async () => {
    const { closing, settle, counted } = setUp();
    await closing.add([1]);
    await settle([1]);
    await settle([]);
    expect(counted()).toBe(0);
  });

  it('does not count a tab that only got a new id, as it can when it goes to sleep', async () => {
    const { closing, settle, counted } = setUp();
    await closing.add([1]);
    await closing.replaceTabId(1, 10);
    await settle([10], [10]);
    expect(counted()).toBe(0);
    await settle([]);
    expect(counted()).toBe(1);
  });

  it('does not read the tabs when nothing is being parked', async () => {
    const { closing, counted } = setUp();
    await closing.settle(() => Promise.reject(new Error('Not needed')));
    expect(counted()).toBe(0);
  });

  it('tries again later if the tabs cannot be read', async () => {
    const { closing, settle, counted } = setUp();
    await closing.add([1]);
    await expect(closing.settle(() => Promise.reject(new Error('No tabs')))).rejects.toThrow(
      'No tabs',
    );
    await settle([]);
    expect(counted()).toBe(1);
  });
});
