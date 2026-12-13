import { describe, expect, it } from 'vitest';
import {
  buildGroupPrompt,
  parseGroupSuggestions,
  scoreGroupSuggestions,
  type TabSnapshot,
} from './group-suggestions';

function tab(id: number, title = `Tab ${id}`): TabSnapshot {
  return {
    id,
    url: `https://example.com/${id}`,
    title,
    pinned: false,
    audible: false,
  };
}

const tabs = [
  tab(1, 'Tab organiser issues'),
  tab(2, 'Tab organiser pull requests'),
  tab(3, 'BBC News'),
];

describe('buildGroupPrompt', () => {
  it('lists each tab and asks for JSON groups', () => {
    const prompt = buildGroupPrompt(tabs);
    expect(prompt).toContain('{"groups":[{"name":"string","tabIds":[1,2],"reason":"string"}]}');
    expect(prompt).toContain('1\tTab organiser issues\thttps://example.com/1');
    expect(prompt).toContain('3\tBBC News\thttps://example.com/3');
  });
});

describe('parseGroupSuggestions', () => {
  it('reads groups from a JSON object', () => {
    const text = JSON.stringify({
      groups: [{ name: 'Tab organiser', tabIds: [1, 2], reason: 'Same project' }],
    });
    expect(parseGroupSuggestions(text, tabs)).toEqual([
      { name: 'Tab organiser', tabIds: [1, 2], reason: 'Same project' },
    ]);
  });

  it('reads JSON wrapped in a markdown fence', () => {
    const text = [
      'Here is a grouping:',
      '```json',
      '{"groups":[{"name":"News","tabIds":["2","3"],"reason":"Both news"}]}',
      '```',
    ].join('\n');
    expect(parseGroupSuggestions(text, tabs)).toEqual([
      { name: 'News', tabIds: [2, 3], reason: 'Both news' },
    ]);
  });

  it('drops unknown ids and groups with fewer than two known tabs', () => {
    const text = JSON.stringify({
      groups: [
        { name: 'Broken', tabIds: [1, 99], reason: 'One real tab' },
        { name: 'Also broken', tabIds: [3], reason: 'Singleton' },
        { name: 'Kept', tabIds: [1, 2, 1], reason: 'Duplicates removed' },
      ],
    });
    expect(parseGroupSuggestions(text, tabs)).toEqual([
      { name: 'Kept', tabIds: [1, 2], reason: 'Duplicates removed' },
    ]);
  });

  it('rejects a reply with no JSON object', () => {
    expect(() => parseGroupSuggestions('I would group the github tabs.', tabs)).toThrow(
      'Model reply did not contain a JSON object.',
    );
  });

  it('rejects JSON that is not a group list', () => {
    expect(() => parseGroupSuggestions('{"note":"no groups"}', tabs)).toThrow(
      'Model reply JSON did not match {"groups":[...]}.',
    );
  });
});

describe('scoreGroupSuggestions', () => {
  it('counts an expectation matched when a group contains those tabs', () => {
    const score = scoreGroupSuggestions(
      [{ name: 'Repo', tabIds: [1, 2, 3], reason: 'All of them' }],
      [{ tabIds: [1, 2] }, { tabIds: [4] }],
    );
    expect(score).toEqual({
      matched: 1,
      total: 2,
      misses: ['missing a group that contains tabs 4'],
    });
  });
});
