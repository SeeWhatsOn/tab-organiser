import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../../saved-values/fake-saved-value';
import { createIntro, introToShow } from './intro';

function setUp(stored?: unknown) {
  const store = { ...fakeSavedValue(stored), inTurn: <T>(change: () => Promise<T>) => change() };
  return createIntro(store);
}

describe('createIntro', () => {
  it('has nothing to show or do for someone who updates, until they are offered it', async () => {
    const intro = setUp();
    expect(await intro.load()).toEqual({});
    await intro.offerOnce();
    expect(await intro.load()).toEqual({ offer: 'pending' });
  });

  it('makes the offer once, whatever the answer', async () => {
    const intro = setUp();
    await intro.offerOnce();
    await intro.answerOffer();
    await intro.offerOnce();
    expect(await intro.load()).toEqual({ offer: 'answered' });
  });

  it('never offers it to someone who started with it', async () => {
    const intro = setUp();
    await intro.start();
    await intro.offerOnce();
    expect((await intro.load()).offer).toBe('answered');
  });

  it('starts with a first run to do and a notice to show', async () => {
    const intro = setUp();
    await intro.start();
    expect(await intro.load()).toMatchObject({ firstRun: 'pending', notice: 'pending' });
    await intro.finishFirstRun();
    await intro.dismissNotice();
    expect(await intro.load()).toMatchObject({ firstRun: 'done', notice: 'seen' });
  });

  it('does not repeat the first run when Autopilot is turned off and on again', async () => {
    const intro = setUp();
    await intro.start();
    await intro.finishFirstRun();
    await intro.start();
    expect((await intro.load()).firstRun).toBe('done');
  });

  it.each([[null], ['done'], [{ firstRun: 'maybe' }]])(
    'fails when damaged, and turning Autopilot on again repairs it: %j',
    async (stored) => {
      const intro = setUp(stored);
      await expect(intro.load()).rejects.toThrow('damaged');
      await intro.start();
      expect((await intro.load()).firstRun).toBe('pending');
    },
  );
});

describe('introToShow', () => {
  it('shows the offer first, and the notice only while Autopilot is on', () => {
    expect(introToShow({ offer: 'pending', notice: 'pending' }, true)).toBe('offer');
    expect(introToShow({ offer: 'answered', notice: 'pending' }, true)).toBe('notice');
    expect(introToShow({ offer: 'answered', notice: 'pending' }, false)).toBeUndefined();
    expect(introToShow({ notice: 'seen' }, true)).toBeUndefined();
  });
});
