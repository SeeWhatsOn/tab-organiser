import { describe, expect, it } from 'vitest';
import { suggestTabs, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const DAY = 24 * 60 * 60_000;

const tabs: TabSnapshot[] = [
  tab(1, 'Tab organiser issues'),
  tab(2, 'Tab organiser pull requests'),
  { ...tab(3, 'BBC News'), lastAccessed: NOW - 10 * DAY },
];

const GOOD_REPLY = JSON.stringify({
  groups: [{ name: 'Tab organiser', tabIds: [1, 2], reason: 'Same project' }],
});
const GOOD_GROUPS = [{ name: 'Tab organiser', tabIds: [1, 2], reason: 'Same project' }];

function tab(id: number, title: string): TabSnapshot {
  return {
    id,
    url: `https://example.com/${id}`,
    title,
    lastAccessed: NOW,
    pinned: false,
    audible: false,
  };
}

/** Runs `suggestTabs` with a fake model that gives these replies in order, then an empty one. */
async function runWithReplies(...replies: string[]) {
  const prompts: string[] = [];
  const result = await suggestTabs({
    tabs,
    now: NOW,
    ai: async (prompt) => {
      prompts.push(prompt);
      return replies[prompts.length - 1] ?? '';
    },
  });
  return { ...result, prompts };
}

describe('suggestTabs: groups from the AI', () => {
  it('returns the groups alongside the rule-based suggestions, from one call', async () => {
    const { close, groups, ai, prompts } = await runWithReplies(GOOD_REPLY);
    expect(close).toEqual([expect.objectContaining({ tabId: 3 })]);
    expect(groups).toEqual(GOOD_GROUPS);
    expect(ai).toEqual({ state: 'done' });
    expect(prompts).toHaveLength(1);
  });

  it('gives the AI the id, title and URL of each tab', async () => {
    const { prompts } = await runWithReplies(GOOD_REPLY);
    expect(prompts[0]).toContain('1\tTab organiser issues\thttps://example.com/1');
    expect(prompts[0]).toContain('3\tBBC News\thttps://example.com/3');
  });

  it('reads JSON wrapped in a markdown fence, with ids as text', async () => {
    const { groups } = await runWithReplies(
      [
        'Here is a grouping:',
        '```json',
        '{"groups":[{"name":"News","tabIds":["2","3"],"reason":"Both news"}]}',
        '```',
      ].join('\n'),
    );
    expect(groups).toEqual([{ name: 'News', tabIds: [2, 3], reason: 'Both news' }]);
  });

  it('drops unknown ids and groups with fewer than two known tabs', async () => {
    const { groups } = await runWithReplies(
      JSON.stringify({
        groups: [
          { name: 'Broken', tabIds: [1, 99], reason: 'One real tab' },
          { name: 'Also broken', tabIds: [3], reason: 'Singleton' },
          { name: 'Kept', tabIds: [1, 2, 1], reason: 'Duplicates removed' },
        ],
      }),
    );
    expect(groups).toEqual([{ name: 'Kept', tabIds: [1, 2], reason: 'Duplicates removed' }]);
  });

  it('does not call the AI when there are too few tabs to group', async () => {
    const result = await suggestTabs({
      tabs: tabs.slice(0, 1),
      now: NOW,
      ai: () => Promise.reject(new Error('should not be called')),
    });
    expect(result).toEqual({ close: [], groups: [], ai: { state: 'done' } });
  });
});

describe('suggestTabs: when the AI goes wrong', () => {
  it.each(['I would group the first two tabs.', '{"groups":[', '{"note":"no groups"}'])(
    'asks once more after the unreadable reply %j',
    async (badReply) => {
      const { groups, ai, prompts } = await runWithReplies(badReply, GOOD_REPLY);
      expect(groups).toEqual(GOOD_GROUPS);
      expect(ai).toEqual({ state: 'done' });
      expect(prompts).toHaveLength(2);
    },
  );

  // Models run at temperature 0, so the same prompt would usually get the same bad reply.
  it('tells the AI what was wrong when it asks again', async () => {
    const { prompts } = await runWithReplies('{"note":"no groups"}', GOOD_REPLY);
    expect(prompts[1]).toContain('BBC News');
    expect(prompts[1]).toContain('did not match {"groups":[...]}');
  });

  it('gives up after two unreadable replies and keeps the rule-based suggestions', async () => {
    const { close, groups, ai, prompts } = await runWithReplies('no', 'still no', GOOD_REPLY);
    expect(close).toEqual([expect.objectContaining({ tabId: 3 })]);
    expect(groups).toEqual([]);
    expect(ai).toEqual({
      state: 'failed',
      message: 'Model reply did not contain a JSON object.',
    });
    expect(prompts).toHaveLength(2);
  });

  it('does not retry when the model call itself fails', async () => {
    let calls = 0;
    const result = await suggestTabs({
      tabs,
      now: NOW,
      ai: () => {
        calls += 1;
        return Promise.reject(new Error('Server stopped'));
      },
    });
    expect(result).toEqual({
      close: [expect.objectContaining({ tabId: 3 })],
      groups: [],
      ai: { state: 'failed', message: 'Server stopped' },
    });
    expect(calls).toBe(1);
  });
});
