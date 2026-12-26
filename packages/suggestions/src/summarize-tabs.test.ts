import { describe, expect, it } from 'vitest';
import { summarizeTabs } from './summarize-tabs';
import type { TabSnapshot } from './tab-snapshot';

function tab(id: number, change: Partial<TabSnapshot> = {}): TabSnapshot {
  return {
    id,
    url: `https://travel.test/${id}`,
    title: `Kyoto ${id}`,
    pinned: false,
    audible: false,
    ...change,
  };
}

function fakeAi(...replies: string[]) {
  const prompts: string[] = [];
  const ai = async (prompt: string) => {
    prompts.push(prompt);
    return replies.shift() ?? '';
  };
  return { ai, prompts };
}

const REPLY = '{"title":"Kyoto trip","summary":"You were planning a trip to Kyoto."}';

describe('summarizeTabs', () => {
  it('returns a title and a summary', async () => {
    const { ai } = fakeAi(REPLY);
    expect(await summarizeTabs({ tabs: [tab(1)], ai })).toEqual({
      title: 'Kyoto trip',
      summary: 'You were planning a trip to Kyoto.',
    });
  });

  it('sends titles, sites and paths, never the rest of an address', async () => {
    const { ai, prompts } = fakeAi(REPLY);
    const url = 'https://travel.test/temples?token=secret#share';
    await summarizeTabs({ tabs: [tab(1, { url, task: 'My own name' })], ai });
    expect(prompts[0]).toContain('travel.test/temples');
    expect(prompts[0]).not.toMatch(/secret|share|My own name/);
  });

  it('leaves out incognito tabs and unsent sites, and sends nothing if none are left', async () => {
    const { ai, prompts } = fakeAi(REPLY);
    const bank = tab(2, { url: 'https://bank.test/loans', title: 'Loans' });
    const secret = tab(3, { incognito: true, title: 'Secret' });
    await summarizeTabs({ tabs: [tab(1), bank, secret], ai, unsentSites: ['bank.test'] });
    expect(prompts[0]).not.toMatch(/Loans|Secret/);
    const none = await summarizeTabs({ tabs: [bank, secret], ai, unsentSites: ['bank.test'] });
    expect(none).toBeUndefined();
    expect(prompts).toHaveLength(1);
  });

  it('sends 40 tabs at most', async () => {
    const { ai, prompts } = fakeAi(REPLY);
    await summarizeTabs({ tabs: Array.from({ length: 60 }, (_, index) => tab(index + 1)), ai });
    expect(prompts[0]).toContain('Kyoto 40');
    expect(prompts[0]).not.toContain('Kyoto 41');
  });

  it('asks once more when the reply cannot be read, then fails', async () => {
    const second = fakeAi('Sure!', REPLY);
    expect(await summarizeTabs({ tabs: [tab(1)], ai: second.ai })).toBeDefined();
    const never = fakeAi('Sure!', '{"title":"Kyoto"}');
    await expect(summarizeTabs({ tabs: [tab(1)], ai: never.ai })).rejects.toThrow('summary');
  });

  it('keeps two sentences at most, and tidies the text', async () => {
    const summary = 'You compared trains.\\nYou read about temples in Kyoto. You also ate. Bye.';
    const { ai } = fakeAi(`{"title":"  Kyoto  ","summary":"${summary}"}`);
    expect(await summarizeTabs({ tabs: [tab(1)], ai })).toEqual({
      title: 'Kyoto',
      summary: 'You compared trains. You read about temples in Kyoto.',
    });
  });
});
