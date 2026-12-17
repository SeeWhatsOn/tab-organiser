import { describe, expect, it } from 'vitest';
import { createBrowserStart } from './browser-start';
import { fakeSavedValue } from '../saved-values/fake-saved-value';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const MINUTE = 60_000;

describe('createBrowserStart', () => {
  it('counts the first minute after the first event as starting, while tabs are restored', async () => {
    const { isStarting } = createBrowserStart(fakeSavedValue());
    expect(await isStarting(NOW)).toBe(true);
    expect(await isStarting(NOW + MINUTE - 1)).toBe(true);
    expect(await isStarting(NOW + MINUTE)).toBe(false);
  });

  it('does not start again when Chrome stops and restarts the service worker', async () => {
    const saved = fakeSavedValue();
    await createBrowserStart(saved).isStarting(NOW);
    expect(await createBrowserStart(saved).isStarting(NOW + MINUTE)).toBe(false);
  });
});
