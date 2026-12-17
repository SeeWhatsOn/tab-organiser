import { describe, expect, it } from 'vitest';
import type { ModelSettings } from './model-settings';
import { parseModelSettings } from './parse-model-settings';

const lmStudio: ModelSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:1234/v1',
  model: 'd1-3b-mlx',
};

const claude: ModelSettings = {
  provider: 'anthropic',
  apiKey: 'sk-ant-made-up',
  model: 'claude-haiku-5-5',
};
const gpt: ModelSettings = { provider: 'openai', apiKey: 'sk-made-up', model: 'gpt-6-luna' };

describe('parseModelSettings', () => {
  it('uses the built-in model when nothing is saved', () => {
    expect(parseModelSettings(undefined)).toEqual({ provider: 'chrome-nano' });
  });

  it.each<ModelSettings>([{ provider: 'chrome-nano' }, lmStudio, claude, gpt])(
    'keeps saved %j',
    (saved) => {
      expect(parseModelSettings(saved)).toEqual(saved);
    },
  );

  it('keeps a cloud choice whose key was deleted, so the user is told to add one', () => {
    expect(parseModelSettings({ ...gpt, apiKey: '' })).toEqual({ ...gpt, apiKey: '' });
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
    { ...claude, model: '' },
    { ...claude, apiKey: 7 },
    { provider: 'openai', model: 'gpt-6-luna' },
  ])('treats damaged settings %j as the built-in model', (stored) => {
    expect(parseModelSettings(stored)).toEqual({ provider: 'chrome-nano' });
  });
});
