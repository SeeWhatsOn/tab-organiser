import type { ModelSettings, ModelStatus } from '@tab-organiser/ai';
import { describe, expect, it } from 'vitest';
import { findReadyAi } from './ready-ai';

const nano: ModelSettings = { provider: 'chrome-nano' };
const ollama: ModelSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:11434/v1',
  model: 'small',
};
const openai: ModelSettings = { provider: 'openai', apiKey: 'made-up', model: 'any' };
const READY: ModelStatus = { state: 'ready' };
const STOPPED: ModelStatus = { state: 'unavailable', message: 'Ollama isn’t running.' };

/** Answers for each provider, and notes which were checked. */
function fakeStatus(statuses: Partial<Record<ModelSettings['provider'], ModelStatus>>) {
  const checked: string[] = [];
  const getStatus = async ({ provider }: ModelSettings) => {
    checked.push(provider);
    return statuses[provider] ?? STOPPED;
  };
  return { checked, getStatus };
}

describe('findReadyAi', () => {
  it('uses the chosen AI when it is ready, without checking another', async () => {
    const { checked, getStatus } = fakeStatus({ 'local-server': READY, 'chrome-nano': READY });
    expect(await findReadyAi(ollama, getStatus)).toEqual({ status: READY, toUse: ollama });
    expect(checked).toEqual(['local-server']);
  });

  it('uses Chrome’s own AI while a local server is not ready, and keeps saying why', async () => {
    const { getStatus } = fakeStatus({ 'chrome-nano': READY });
    expect(await findReadyAi(ollama, getStatus)).toEqual({
      status: STOPPED,
      toUse: nano,
      isBackup: true,
    });
  });

  it.each<ModelStatus>([STOPPED, { state: 'downloadable' }, { state: 'downloading' }])(
    'uses nothing when Chrome’s own AI is not ready either: $state',
    async (status) => {
      const { getStatus } = fakeStatus({ 'chrome-nano': status });
      expect(await findReadyAi(ollama, getStatus)).toEqual({ status: STOPPED });
    },
  );

  it.each([openai, nano])('has no backup for $provider', async (settings) => {
    const { checked, getStatus } = fakeStatus({});
    expect(await findReadyAi(settings, getStatus)).toEqual({ status: STOPPED });
    expect(checked).toEqual([settings.provider]);
  });
});
