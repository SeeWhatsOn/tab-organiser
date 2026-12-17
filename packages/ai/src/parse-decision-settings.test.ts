import { describe, expect, it } from 'vitest';
import { parseDecisionSettings } from './parse-decision-settings';

describe('parseDecisionSettings', () => {
  it('reads a model on this computer', () => {
    expect(parseDecisionSettings({ baseUrl: 'localhost:11434', model: 'clef-flash' })).toEqual({
      baseUrl: 'http://localhost:11434/v1',
      model: 'clef-flash',
    });
  });

  it.each([
    ['nothing saved', undefined],
    ['damaged', 'clef-flash'],
    ['no model', { baseUrl: 'http://localhost:11434/v1', model: '' }],
    ['another computer', { baseUrl: 'http://192.168.1.20:11434/v1', model: 'clef-flash' }],
    ['a cloud server', { baseUrl: 'https://api.example.com/v1', model: 'clef-flash' }],
    ['an Ollama cloud model', { baseUrl: 'http://localhost:11434/v1', model: 'clef-flash:cloud' }],
  ])('turns decisions off when %s', (_, stored) => {
    expect(parseDecisionSettings(stored)).toBeUndefined();
  });
});
