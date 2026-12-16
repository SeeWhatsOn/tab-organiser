import { describe, expect, it } from 'vitest';
import type { ModelSettings } from './model-settings';
import { parseModelSettings } from './parse-model-settings';

const lmStudio: ModelSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:1234/v1',
  model: 'd1-3b-mlx',
};

describe('parseModelSettings', () => {
  it('uses the built-in model when nothing is saved', () => {
    expect(parseModelSettings(undefined)).toEqual({ provider: 'chrome-nano' });
  });

  it.each<ModelSettings>([{ provider: 'chrome-nano' }, lmStudio])('keeps saved %j', (saved) => {
    expect(parseModelSettings(saved)).toEqual(saved);
  });

  it.each([
    null,
    'local-server',
    { provider: 'unknown' },
    { provider: 'local-server' },
    { ...lmStudio, model: '' },
    { ...lmStudio, model: 7 },
    { ...lmStudio, baseUrl: 'not an address' },
    { ...lmStudio, baseUrl: 'ftp://localhost/v1' },
  ])('treats damaged settings %j as the built-in model', (stored) => {
    expect(parseModelSettings(stored)).toEqual({ provider: 'chrome-nano' });
  });
});
