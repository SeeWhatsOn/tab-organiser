import { describe, expect, it } from 'vitest';
import {
  isOnThisComputer,
  modelServerAddress,
  parseServerAddress,
  staysOnThisComputer,
  isOllama,
} from './server-address';

function staysHere(baseUrl: string, model = 'qwen3.5:9b') {
  return staysOnThisComputer({ provider: 'local-server', baseUrl, model });
}

describe('staysOnThisComputer', () => {
  it('is true for the built-in model', () => {
    expect(staysOnThisComputer({ provider: 'chrome-nano' })).toBe(true);
  });

  it.each(['openai', 'anthropic'] as const)('is false for %s', (provider) => {
    expect(staysOnThisComputer({ provider, apiKey: 'made-up', model: 'any' })).toBe(false);
  });

  it.each([
    'http://localhost:11434/v1',
    'http://LOCALHOST:1234/v1',
    'http://ollama.localhost/v1',
    'http://127.0.0.1:1234/v1',
    'http://127.8.9.10/v1',
    'http://[::1]:1234/v1',
  ])('is true for %s', (address) => {
    expect(staysHere(address)).toBe(true);
  });

  it.each([
    'http://192.168.1.20:11434/v1',
    'http://10.0.0.5/v1',
    'http://my-mac.local:1234/v1',
    'https://api.example.com/v1',
    'http://localhost.example.com/v1',
    'http://127.0.0.1.example.com/v1',
    'http://notlocalhost/v1',
    'http://localhost@example.com/v1',
    'not an address',
  ])('is false for %s', (address) => {
    expect(staysHere(address)).toBe(false);
  });

  it.each(['gemma4:cloud', 'gpt-oss:120b-cloud'])(
    'is false for %s, which Ollama runs on its own cloud',
    (model) => {
      expect(staysHere('http://localhost:11434/v1', model)).toBe(false);
    },
  );

  it('is true for a local model with "cloud" elsewhere in its name', () => {
    expect(staysHere('http://localhost:11434/v1', 'cloud-helper:7b')).toBe(true);
  });
});

describe('isOnThisComputer', () => {
  it('judges the address alone', () => {
    expect(isOnThisComputer('http://localhost:11434/v1')).toBe(true);
    expect(isOnThisComputer('http://192.168.1.20:11434/v1')).toBe(false);
  });
});

describe('parseServerAddress', () => {
  it.each([
    ['http://localhost:11434', 'http://localhost:11434/v1'],
    ['  http://localhost:11434/  ', 'http://localhost:11434/v1'],
    ['localhost:1234', 'http://localhost:1234/v1'],
    ['http://localhost:1234/v1/', 'http://localhost:1234/v1'],
    ['https://example.com/ai/v1?key=1#top', 'https://example.com/ai/v1'],
  ])('turns %j into %s', (typed, expected) => {
    expect(parseServerAddress(typed)).toBe(expected);
  });

  // Chrome reads `*` as a wildcard, so it would ask for access to every site.
  it.each([
    '*',
    '*.example.com',
    '',
    '   ',
    'http://',
    'ftp://localhost',
    'file:///etc',
    'http://me:secret@localhost',
  ])('rejects %j', (typed) => {
    expect(parseServerAddress(typed)).toBeUndefined();
  });
});

describe('modelServerAddress', () => {
  it.each([
    [{ provider: 'chrome-nano' as const }, undefined],
    [
      { provider: 'local-server' as const, baseUrl: 'http://localhost:1234/v1', model: 'a' },
      'http://localhost:1234/v1',
    ],
    [{ provider: 'openai' as const, apiKey: '', model: 'a' }, 'https://api.openai.com/v1'],
    [{ provider: 'anthropic' as const, apiKey: '', model: 'a' }, 'https://api.anthropic.com/v1'],
  ])('is the only address %j needs', (settings, expected) => {
    expect(modelServerAddress(settings)).toBe(expected);
  });
});

describe('isOllama', () => {
  it.each([
    ['http://localhost:11434/v1', true],
    ['http://192.168.1.5:11434/v1', true],
    ['http://localhost:1234/v1', false],
    ['not an address', false],
  ])('knows Ollama by its port: %s', (address, expected) => {
    expect(isOllama(address)).toBe(expected);
  });
});
