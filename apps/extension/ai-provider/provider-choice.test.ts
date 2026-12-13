import { describe, expect, it } from 'vitest';
import type { ModelSettings } from '@tab-organiser/models';
import { createProviderChoice, type ProviderStore } from './provider-choice';

const lmStudio: ModelSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:1234/v1',
  model: 'd1-3b-mlx',
};

function fakeStore(initial?: unknown): ProviderStore {
  let value = initial;
  return {
    get: async () => value,
    set: async (next) => {
      // Copy through JSON, as chrome.storage does.
      value = JSON.parse(JSON.stringify(next));
    },
  };
}

describe('createProviderChoice', () => {
  it('starts with the built-in model when nothing is saved', async () => {
    expect(await createProviderChoice(fakeStore()).load()).toEqual({ provider: 'chrome-nano' });
  });

  it('keeps a local server choice after a restart', async () => {
    const store = fakeStore();
    await createProviderChoice(store).save(lmStudio);
    expect(await createProviderChoice(store).load()).toEqual(lmStudio);
  });

  it('can switch back to the built-in model', async () => {
    const choice = createProviderChoice(fakeStore(lmStudio));
    await choice.save({ provider: 'chrome-nano' });
    expect(await choice.load()).toEqual({ provider: 'chrome-nano' });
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
  ])('treats damaged choice %j as the built-in model', async (stored) => {
    expect(await createProviderChoice(fakeStore(stored)).load()).toEqual({
      provider: 'chrome-nano',
    });
  });
});
