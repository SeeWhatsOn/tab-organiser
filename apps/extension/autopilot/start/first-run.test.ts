import { describe, expect, it } from 'vitest';
import { createActivityLog } from '../log/activity-log';
import { runFirstTime, type FirstRun } from './first-run';

const NOW = Date.UTC(2026, 11, 26, 12);

function setUp() {
  let value: unknown;
  const log = createActivityLog({
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  });
  const did: string[] = [];
  const first: FirstRun = {
    log,
    isAllowed: async () => true,
    group: async () => void did.push('group'),
    describeLater: async () => 'Later it would put 3 tabs to sleep.',
    tell: async () => void did.push('tell'),
    finish: async () => void did.push('finish'),
  };
  return { first, log, did };
}

const fail = async () => {
  throw new Error('storage is broken');
};

describe('runFirstTime', () => {
  it('only groups, then says what it would do later', async () => {
    const { first, log, did } = setUp();
    await runFirstTime(NOW, first);
    expect(did).toEqual(['group', 'tell', 'finish']);
    expect((await log.list())[0]?.note).toContain('Later it would put 3 tabs to sleep.');
  });

  it('stays the first run if it was paused', async () => {
    const { first, did } = setUp();
    await runFirstTime(NOW, { ...first, isAllowed: async () => false });
    expect(did).toEqual(['group']);
  });

  // Sleeping can lose text, so it must not start before the user has been told.
  it.each(['describeLater', 'tell'] as const)(
    'stays the first run, and says why, if %s fails',
    async (call) => {
      const { first, log, did } = setUp();
      await runFirstTime(NOW, { ...first, [call]: fail });
      expect(did).not.toContain('finish');
      expect((await log.list())[0]?.problem).toBe('storage is broken');
    },
  );
});
