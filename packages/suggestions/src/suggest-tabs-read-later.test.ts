import { describe, expect, it } from 'vitest';
import { suggestTabs, type TabSnapshot } from './index';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);

function tab(id: number, title: string, overrides: Partial<TabSnapshot> = {}): TabSnapshot {
  return {
    id,
    url: `https://example.com/${id}`,
    title,
    lastAccessed: NOW,
    pinned: false,
    audible: false,
    ...overrides,
  };
}

/** Asks for read-later hints from a fake model that gives this reply. */
async function hintsFrom(tabs: TabSnapshot[], readLater: unknown[]) {
  const prompts: string[] = [];
  const result = await suggestTabs({
    tabs,
    now: NOW,
    aiKinds: ['readLater'],
    ai: async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({ readLater });
    },
  });
  return { ...result, prompts };
}

describe('suggestTabs: read-later hints from the AI', () => {
  it('sends the site and path, never the rest of the address', async () => {
    const reset = 'https://www.shop.example/reset?token=made-up-token-123#step-2';
    const { prompts } = await hintsFrom([tab(1, 'Choose a new password', { url: reset })], []);
    expect(prompts[0]).toContain('shop.example/reset');
    expect(prompts[0]).not.toContain('made-up-token');
    expect(prompts[0]).not.toContain('step-2');
  });

  it('returns the tab and a reason', async () => {
    const { readLater } = await hintsFrom(
      [tab(1, 'How tides work'), tab(2, 'Inbox')],
      [{ tabId: 1, reason: 'A long article' }],
    );
    expect(readLater).toEqual([
      {
        tabId: 1,
        title: 'How tides work',
        url: 'https://example.com/1',
        reason: 'A long article',
      },
    ]);
  });

  it('drops unknown tabs, repeats and hints without a reason', async () => {
    const { readLater } = await hintsFrom(
      [tab(1, 'How tides work'), tab(2, 'Inbox')],
      [
        { tabId: 99, reason: 'Made up' },
        { tabId: 2, reason: ' ' },
        { tabId: '1', reason: 'A long article' },
        { tabId: 1, reason: 'Again' },
        'nonsense',
      ],
    );
    expect(readLater.map(({ tabId, reason }) => [tabId, reason])).toEqual([[1, 'A long article']]);
  });

  it('only asks about web pages that are not in use', async () => {
    const { prompts, readLater } = await hintsFrom(
      [
        tab(1, 'Grouped article', { isGrouped: true }),
        tab(2, 'Pinned mail', { pinned: true }),
        tab(3, 'Playing video', { audible: true }),
        tab(4, 'Browser settings', { url: 'chrome://settings' }),
        tab(5, 'Private reading', { incognito: true }),
      ],
      [1, 2, 3, 4, 5].map((tabId) => ({ tabId, reason: 'Looks long' })),
    );
    expect(prompts[0]).toContain('Grouped article');
    expect(prompts[0]).not.toMatch(/Pinned mail|Playing video|Browser settings|Private reading/);
    expect(readLater.map(({ tabId }) => tabId)).toEqual([1]);
  });

  it('asks about a page once when it is open twice', async () => {
    const url = 'https://example.com/article';
    const { readLater } = await hintsFrom(
      [tab(1, 'Article', { url }), tab(2, 'Article', { url })],
      [1, 2].map((tabId) => ({ tabId, reason: 'Looks long' })),
    );
    expect(readLater).toHaveLength(1);
  });

  it('asks once about copies that differ only in tracking, and picks the last one used', async () => {
    const url = 'https://example.com/article';
    const { prompts, readLater } = await hintsFrom(
      [
        tab(1, 'Article', { url, lastAccessed: NOW - 1000 }),
        tab(2, 'Article', { url: `${url}?utm_source=mail` }),
        tab(3, 'Article', { url: `${url}?topic=tides` }),
      ],
      [1, 2, 3].map((tabId) => ({ tabId, reason: 'Looks long' })),
    );
    expect(prompts[0]).not.toContain(`${url}\n`);
    expect(readLater.map(({ tabId }) => tabId)).toEqual([2, 3]);
  });

  it('does not call the AI when there is nothing to ask about', async () => {
    const { prompts, ai } = await hintsFrom([tab(1, 'Mail', { pinned: true })], []);
    expect(prompts).toEqual([]);
    expect(ai).toEqual({ state: 'done' });
  });
});

describe('suggestTabs: several kinds of AI suggestion', () => {
  const tabs = [tab(1, 'How tides work'), tab(2, 'Why the moon moves')];

  it('keeps the kinds that worked when another fails', async () => {
    const result = await suggestTabs({
      tabs,
      now: NOW,
      ai: async (prompt) => {
        if (prompt.includes('"groups"')) throw new Error('Too long');
        return '{"readLater":[{"tabId":1,"reason":"A long article"}]}';
      },
    });
    expect(result.ai).toEqual({ state: 'failed', message: 'Too long' });
    expect(result.groups).toEqual([]);
    expect(result.readLater).toHaveLength(1);
  });

  it('asks only for the kinds it was told to', async () => {
    const prompts: string[] = [];
    await suggestTabs({
      tabs,
      now: NOW,
      aiKinds: ['groups'],
      ai: async (prompt) => {
        prompts.push(prompt);
        return '{"groups":[]}';
      },
    });
    expect(prompts).toHaveLength(1);
  });
});
