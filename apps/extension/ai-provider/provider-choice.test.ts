import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import type { ModelSettings } from '@tab-organiser/ai';
import { createProviderChoice } from './provider-choice';

const lmStudio: ModelSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:1234/v1',
  model: 'd1-3b-mlx',
};

function fakeStore(initial?: unknown): SavedValue {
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

  it('keeps a cloud provider chosen after its key is deleted', async () => {
    const claude: ModelSettings = {
      provider: 'anthropic',
      apiKey: 'sk-made-up',
      model: 'claude-haiku-5-5',
    };
    const store = fakeStore();
    const choice = createProviderChoice(store);
    await choice.save(claude);
    expect(await choice.load()).toEqual(claude);
    await choice.save({ ...claude, apiKey: '' });
    expect(await choice.load()).toEqual({ ...claude, apiKey: '' });
  });

  it('leaves no key behind when another provider is chosen', async () => {
    const store = fakeStore({ provider: 'openai', apiKey: 'sk-made-up', model: 'gpt-6-luna' });
    await createProviderChoice(store).save({ provider: 'chrome-nano' });
    expect(JSON.stringify(await store.get())).not.toContain('sk-made-up');
  });

  it('goes back to the built-in model when the saved choice is damaged', async () => {
    const store = fakeStore({ ...lmStudio, baseUrl: 'not an address' });
    expect(await createProviderChoice(store).load()).toEqual({ provider: 'chrome-nano' });
  });
});
