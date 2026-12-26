import type { ModelSettings } from '@tab-organiser/ai';
import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import { createBackgroundConsent } from './background-consent';

const nano: ModelSettings = { provider: 'chrome-nano' };
const openai: ModelSettings = { provider: 'openai', apiKey: 'made-up', model: 'any' };
const anthropic: ModelSettings = { ...openai, provider: 'anthropic' };
const server = (baseUrl: string, model = 'small'): ModelSettings => ({
  provider: 'local-server',
  baseUrl,
  model,
});

describe('createBackgroundConsent', () => {
  it('needs no consent for a model on this computer', async () => {
    const consent = createBackgroundConsent(fakeSavedValue());
    expect(await consent.isGiven(nano)).toBe(true);
    expect(await consent.isGiven(server('http://localhost:11434/v1'))).toBe(true);
  });

  it.each([
    ['a cloud provider', openai],
    ['a server on another computer', server('http://192.168.1.5:11434/v1')],
    ['an Ollama cloud model', server('http://localhost:11434/v1', 'big:cloud')],
  ])('needs consent for %s', async (_name, settings) => {
    const consent = createBackgroundConsent(fakeSavedValue());
    expect(await consent.isGiven(settings)).toBe(false);
    await consent.give(settings);
    expect(await consent.isGiven(settings)).toBe(true);
    await consent.withdraw();
    expect(await consent.isGiven(settings)).toBe(false);
  });

  it('covers only the recipient it was given for', async () => {
    const consent = createBackgroundConsent(fakeSavedValue());
    await consent.give(openai);
    expect(await consent.isGiven({ ...openai, model: 'another' })).toBe(true);
    expect(await consent.isGiven(anthropic)).toBe(false);
    expect(await consent.isGiven(server('http://192.168.1.5:11434/v1'))).toBe(false);
  });

  it('never saves the key', async () => {
    const store = fakeSavedValue();
    await createBackgroundConsent(store).give(openai);
    expect(JSON.stringify(await store.get())).not.toContain('made-up');
  });

  it.each([true, null, {}, 'yes'])('never takes a damaged answer as a yes: %j', async (stored) => {
    expect(await createBackgroundConsent(fakeSavedValue(stored)).isGiven(openai)).toBe(false);
  });
});
