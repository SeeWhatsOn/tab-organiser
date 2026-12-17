import { describe, expect, it } from 'vitest';
import { noAnswer } from '@tab-organiser/ai/ai-function';
import { compareTexts } from '@tab-organiser/ai/compare-texts';
import { applySavedTopics, sortTopics, type SavedTopics, type TabSnapshot } from './index';

const RAMEN = tab(901, 'Ramen recipe', 'https://food.test/ramen?utm_source=mail#steps');
const UDON = tab(902, 'Udon broth', 'https://noodles.test/udon');
const BIKE = tab(903, 'Fix a puncture', 'https://bikes.test/puncture');
const BLANK = tab(904, 'New Tab', 'chrome://newtab/');

function tab(
  id: number,
  title: string,
  url: string,
  state: Partial<TabSnapshot> = {},
): TabSnapshot {
  return { id, title, url, pinned: false, audible: false, windowId: 1, isGrouped: false, ...state };
}

function reply(...groups: { name: string; tabs: unknown[] }[]): string {
  return JSON.stringify({ groups });
}

/** Sorts with a fake model that gives these replies in order, then an empty one. */
async function sortWith(tabs: TabSnapshot[], saved: SavedTopics, ...replies: string[]) {
  const prompts: string[] = [];
  const result = await sortTopics({
    tabs,
    saved,
    ai: async (prompt) => {
      prompts.push(prompt);
      return replies[prompts.length - 1] ?? '';
    },
  });
  return { ...result, prompts, topics: result.tabs.map(({ topic }) => topic) };
}

/** Sorts once, and gives what should be saved from it. */
async function savedFrom(tabs: TabSnapshot[], ...replies: string[]): Promise<SavedTopics> {
  return (await sortWith(tabs, new Map(), ...replies)).found;
}

/** Sorts two tabs with a model that does each of these in order: fail, or reply. */
async function sortThrough(...answers: (Error | string)[]) {
  let sent = 0;
  const result = await sortTopics({
    tabs: [RAMEN, UDON],
    saved: new Map(),
    ai: async () => {
      const answer = answers[sent++] ?? '';
      if (typeof answer === 'string') return answer;
      throw answer;
    },
  });
  return { ...result, sent };
}

const NOODLES = reply({ name: 'Noodles', tabs: [1, 2] });

describe('sortTopics: asking the model', () => {
  it('sorts tabs into named topics with one call, and suggests a group for each', async () => {
    const { topics, groups, ai, prompts } = await sortWith(
      [RAMEN, UDON, BIKE],
      new Map(),
      reply({ name: 'Noodles', tabs: [1, '2'] }),
    );
    expect(topics).toEqual(['Noodles', 'Noodles', undefined]);
    expect(groups).toEqual([
      {
        name: 'Noodles',
        tabIds: [901, 902],
        reason: 'Their titles and addresses suggest the same topic.',
        windowId: 1,
      },
    ]);
    expect(ai).toEqual({ state: 'done' });
    expect(prompts).toHaveLength(1);
  });

  it('sends short numbers and addresses, without tab ids, params or browser pages', async () => {
    const { prompts } = await sortWith([RAMEN, UDON, BLANK], new Map(), reply());
    expect(prompts[0]).toContain(
      '1: Ramen recipe (food.test/ramen)\n2: Udon broth (noodles.test/udon)',
    );
    expect(prompts[0]).not.toMatch(/90\d|utm_source|New Tab/);
  });

  it('ignores unknown numbers, repeats and empty names', async () => {
    const { topics } = await sortWith(
      [RAMEN, UDON, BIKE],
      new Map(),
      reply(
        { name: 'Noodles', tabs: [1, 2, 2, 9] },
        { name: 'Again', tabs: [1, 3] },
        { name: ' ', tabs: [3] },
      ),
    );
    // "Again" is left with one tab, which doesn't make a topic.
    expect(topics).toEqual(['Noodles', 'Noodles', undefined]);
  });

  it('asks once more if the reply cannot be read, then reports a failure and saves nothing', async () => {
    const { ai, found, prompts } = await sortWith([RAMEN, UDON], new Map(), 'Sure!', 'No idea');
    expect(prompts).toHaveLength(2);
    expect(ai.state).toBe('failed');
    expect(found.size).toBe(0);
  });

  it('asks once more when no answer came and another request could work', async () => {
    const { ai, groups, sent } = await sortThrough(noAnswer({ mayRetry: true }), NOODLES);
    expect(ai).toEqual({ state: 'done' });
    expect(groups).toHaveLength(1);
    expect(sent).toBe(2);
  });

  it.each([
    ['no answer, then an unreadable one', [noAnswer({ mayRetry: true }), 'Sure!']],
    ['an unreadable answer, then none', ['Sure!', noAnswer({ mayRetry: true })]],
    ['no answer twice', [noAnswer({ mayRetry: true }), noAnswer({ mayRetry: true })]],
  ])('never sends the same tabs more than twice: %s', async (_, answers) => {
    const { ai, sent } = await sortThrough(...answers, NOODLES);
    expect(ai.state).toBe('failed');
    expect(sent).toBe(2);
  });

  it.each([
    ['a failure', new Error('Out of credit')],
    ['no answer from a model that charges', noAnswer({ mayRetry: false })],
  ])('does not ask again after %s', async (_, failure) => {
    const { ai, sent } = await sortThrough(failure, NOODLES);
    expect(ai).toEqual({ state: 'failed', message: failure.message });
    expect(sent).toBe(1);
  });

  it('sorts a big window in parts, and offers the topics found so far to the next part', async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      tab(i + 1, `Page ${i}`, `https://a.test/${i}`),
    );
    const { topics, prompts } = await sortWith(
      many,
      new Map(),
      reply({ name: 'Noodles', tabs: [1, 2] }),
      reply({ name: 'noodles', tabs: [5] }),
    );
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('"Noodles"');
    expect(topics[44]).toBe('Noodles');
  });

  it('hands over each part as it finishes, so closing the popup loses nothing', async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      tab(i + 1, `Page ${i}`, `https://a.test/${i}`),
    );
    const steps: string[] = [];
    const { found } = await sortTopics({
      tabs: many,
      saved: new Map(),
      ai: async () => {
        steps.push('asked');
        return reply({ name: 'Noodles', tabs: [1, 2] });
      },
      onFound: async (part) => {
        steps.push(`saved ${part.size}`);
      },
    });
    expect(steps).toEqual(['asked', 'saved 40', 'asked', 'saved 5']);
    expect(found.size).toBe(45);
  });

  it('sends nothing more once results cannot be saved', async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      tab(i + 1, `Page ${i}`, `https://a.test/${i}`),
    );
    let asked = 0;
    const { ai } = await sortTopics({
      tabs: many,
      saved: new Map(),
      ai: async () => {
        asked += 1;
        return reply();
      },
      onFound: async () => {
        throw new Error('Storage is full');
      },
    });
    expect(ai).toEqual({ state: 'failed', message: 'Storage is full' });
    expect(asked).toBe(1);
  });

  it('keeps the first part when a later part fails', async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      tab(i + 1, `Page ${i}`, `https://a.test/${i}`),
    );
    const { ai, found } = await sortWith(many, new Map(), reply({ name: 'Noodles', tabs: [1, 2] }));
    expect(ai.state).toBe('failed');
    expect(found.size).toBe(40);
  });
});

describe('sortTopics: never asking twice', () => {
  it('uses saved topics without a call, including "no topic fits"', async () => {
    const saved = await savedFrom([RAMEN, UDON, BIKE], reply({ name: 'Noodles', tabs: [1, 2] }));
    const { topics, prompts, found } = await sortWith([RAMEN, UDON, BIKE], saved);
    expect(topics).toEqual(['Noodles', 'Noodles', undefined]);
    expect(prompts).toEqual([]);
    expect(found.size).toBe(0);
  });

  it('knows a page again with another title, tracking or place on the page', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const again = tab(7, '(2) Ramen!', 'https://food.test/ramen?fbclid=x#comments');
    expect((await sortWith([again], saved)).prompts).toEqual([]);
  });

  it('asks about another page on the same site', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const search = tab(7, 'Search', 'https://food.test/ramen?q=tofu');
    expect((await sortWith([RAMEN, UDON, search], saved, reply())).prompts).toHaveLength(1);
  });

  it('sends only the new tabs, with the names of open topics to pick from', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const soba = tab(905, 'Cold soba', 'https://soba.test/');
    const { prompts, topics } = await sortWith(
      [RAMEN, UDON, soba],
      saved,
      reply({ name: 'Noodles', tabs: [1] }),
    );
    expect(prompts[0]).toContain('"Noodles"');
    expect(prompts[0]).not.toContain('Ramen');
    expect(topics).toEqual(['Noodles', 'Noodles', 'Noodles']);
  });

  it('asks once about a page that is open twice', async () => {
    const copy = { ...RAMEN, id: 906 };
    const { prompts, topics } = await sortWith(
      [RAMEN, copy, UDON],
      new Map(),
      reply({ name: 'Noodles', tabs: [1, 2] }),
    );
    expect(prompts[0]?.match(/Ramen recipe/g)).toHaveLength(1);
    expect(topics).toEqual(['Noodles', 'Noodles', 'Noodles']);
  });
});

describe('sortTopics: pages that fitted no topic', () => {
  const SOBA = tab(905, 'Cold soba', 'https://soba.test/');
  const TAX = tab(906, 'Tax return help', 'https://tax.test/help');

  it('sends one again with a page opened later, so the two can start a topic', async () => {
    const saved = await savedFrom([RAMEN, BIKE], reply());
    const { prompts, topics } = await sortWith(
      [RAMEN, BIKE, UDON],
      saved,
      reply({ name: 'Noodles', tabs: [1, 2] }),
    );
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('1: Udon broth (noodles.test/udon)\n2: Ramen recipe');
    expect(topics).toEqual(['Noodles', undefined, 'Noodles']);
  });

  it('adds one to a topic that started later if the words clearly match, without the model', async () => {
    const saved = await savedFrom([RAMEN, BIKE], reply());
    const later = tab(907, 'Ramen recipe from Tokyo', 'https://soup.test/ramen');
    const { tabs } = await sortTopics({
      tabs: [RAMEN, BIKE, later, UDON],
      saved: new Map([
        ...saved,
        ...(await savedFrom([later, UDON], reply({ name: 'Noodles', tabs: [1, 2] }))),
      ]),
      compareTexts,
    });
    expect(tabs.map(({ topic }) => topic)).toEqual(['Noodles', undefined, 'Noodles', 'Noodles']);
  });

  it('never makes a request only for these, or an extra one to fit them in', async () => {
    const saved = await savedFrom([RAMEN, BIKE], reply());
    expect((await sortWith([RAMEN, BIKE], saved)).prompts).toEqual([]);
    const many = Array.from({ length: 40 }, (_, i) =>
      tab(i + 1, `Page ${i}`, `https://a.test/${i}`),
    );
    const { prompts } = await sortWith([RAMEN, BIKE, ...many], saved, reply());
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain('Ramen');
  });

  it('sends one five times at most', async () => {
    let saved: SavedTopics = new Map();
    const open = [RAMEN];
    let timesSent = 0;
    for (let i = 0; i < 8; i += 1) {
      open.push(tab(i + 1, `Page ${i}`, `https://a.test/${i}`));
      const { prompts, found } = await sortWith(open, saved, reply());
      saved = new Map([...saved, ...found]);
      if (prompts[0]?.includes('Ramen')) timesSent += 1;
    }
    expect(timesSent).toBe(5);
  });

  it('does not send a page that has nothing to be compared with', async () => {
    const { prompts, found } = await sortWith([RAMEN], new Map(), reply());
    expect(prompts).toEqual([]);
    expect(found.size).toBe(0);
  });

  it('keeps one on a site to keep from the AI out of the request', async () => {
    const saved = await savedFrom([RAMEN, BIKE], reply());
    const prompts: string[] = [];
    await sortTopics({
      tabs: [RAMEN, BIKE, SOBA, TAX],
      saved,
      unsentSites: ['food.test'],
      ai: async (prompt) => {
        prompts.push(prompt);
        return reply();
      },
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain('Ramen');
  });
});

describe('sortTopics: what it leaves alone', () => {
  const SHED = tab(908, 'Garden shed kits', 'https://sheds.test/kits');

  it('never sends pinned tabs or tabs that already have a topic', async () => {
    const pinned = { ...BIKE, pinned: true };
    const grouped = { ...UDON, topic: 'My dinner', isGrouped: true };
    const { prompts, topics } = await sortWith([RAMEN, SHED, pinned, grouped], new Map(), reply());
    expect(prompts[0]).not.toMatch(/puncture|Udon|My dinner/);
    expect(topics).toEqual([undefined, undefined, undefined, 'My dinner']);
  });

  it('never sends, saves or groups an incognito tab', async () => {
    const secret = { ...UDON, incognito: true };
    const { prompts, found, groups } = await sortWith(
      [RAMEN, BIKE, secret],
      new Map(),
      reply({ name: 'Noodles', tabs: [1, 3] }),
    );
    expect(prompts[0]).not.toContain('Udon');
    expect(found.size).toBe(2);
    expect(groups).toEqual([]);
  });

  it('never sends a page on a site to keep from the AI, or a topic that only such pages have', async () => {
    const bank = tab(905, 'My bank', 'https://my.bank.test/loans');
    const bank2 = tab(906, 'Loan rates', 'https://my.bank.test/rates');
    const prompts: string[] = [];
    const { found } = await sortTopics({
      tabs: [RAMEN, UDON, BIKE, bank, bank2, tab(907, 'Bank letter', 'https://bank.test/letter')],
      saved: await savedFrom(
        [RAMEN, UDON, bank, bank2],
        reply({ name: 'Noodles', tabs: [1, 2] }, { name: 'Debt', tabs: [3, 4] }),
      ),
      unsentSites: ['bank.test'],
      ai: async (prompt) => {
        prompts.push(prompt);
        return reply();
      },
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('"Noodles"');
    expect(prompts[0]).not.toMatch(/bank|Loan|Debt/i);
    // Not saved either, so it can still be sorted once the AI is one that stays on this computer.
    expect(found.size).toBe(1);
  });

  it('suggests no group across windows or with tabs that are already in one', async () => {
    const elsewhere = { ...UDON, windowId: 2 };
    const { groups } = await sortWith(
      [RAMEN, elsewhere],
      new Map(),
      reply({ name: 'Noodles', tabs: [1, 2] }),
    );
    expect(groups).toEqual([]);
  });

  it('only uses saved topics without a model', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const result = await sortTopics({ tabs: [RAMEN, UDON, BIKE], saved });
    expect(result.ai).toEqual({ state: 'off' });
    expect(result.groups).toHaveLength(1);
  });

  it('adds saved topics to tabs for the budget, keeping the topics they have', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const named = { ...UDON, topic: 'My dinner' };
    expect(applySavedTopics([RAMEN, named, BIKE], saved).map(({ topic }) => topic)).toEqual([
      'Noodles',
      'My dinner',
      undefined,
    ]);
  });
});

describe('sortTopics: settling clear tabs without the model', () => {
  const planner = tab(1, 'Kitchen planner', 'https://shop.test/kitchen-planner', {
    topic: 'Kitchen',
  });
  const quotes = tab(2, 'Quotes for a small kitchen', 'https://forum.test/kitchen-quotes', {
    topic: 'Kitchen',
  });
  const running = tab(3, 'Knee pain after long runs', 'https://run.test/knee', {
    topic: 'Running',
  });
  const other = tab(4, 'Choosing a telescope', 'https://stars.test/guide');
  const open = [planner, quotes, running, other];

  /** Sorts the open tabs and one new one, and gives the new one's topic and the prompts. */
  async function sortNew(title: string, url: string, ...replies: string[]) {
    const prompts: string[] = [];
    const { tabs, found } = await sortTopics({
      tabs: [...open, tab(9, title, url)],
      saved: new Map(),
      compareTexts,
      ai: async (prompt) => {
        prompts.push(prompt);
        return replies[prompts.length - 1] ?? reply();
      },
    });
    return { topic: tabs.at(-1)?.topic, prompts, found };
  }

  it('adds a tab to an open topic it clearly matches', async () => {
    const { topic, prompts } = await sortNew('Small kitchen ideas', 'https://diy.test/kitchens');
    expect(topic).toBe('Kitchen');
    expect(prompts).toEqual([]);
  });

  it('never sends or saves the name the user gave a tab group', async () => {
    const { prompts, found } = await sortNew('Induction or gas hob?', 'https://which.test/hobs');
    expect(prompts[0]).not.toMatch(/Kitchen|Running/);
    expect([...found.values()].filter((topic) => typeof topic === 'string')).toEqual([]);
    expect((await sortNew('Small kitchen ideas', 'https://diy.test/kitchens')).found.size).toBe(0);
  });

  it('saves a match with a topic the model named', async () => {
    const saved = await savedFrom([RAMEN, UDON], reply({ name: 'Noodles', tabs: [1, 2] }));
    const { found } = await sortTopics({
      tabs: [RAMEN, UDON, tab(9, 'Best ramen recipe', 'https://soup.test/ramen')],
      saved,
      compareTexts,
    });
    expect([...found.values()]).toEqual(['Noodles']);
  });

  it('asks the model about a tab that matches nothing clearly', async () => {
    const { topic, prompts } = await sortNew('Induction or gas hob?', 'https://which.test/hobs');
    expect(topic).toBeUndefined();
    expect(prompts).toHaveLength(1);
  });

  it('is not fooled by tabs that only share a site', async () => {
    const { prompts } = await sortNew('Sourdough starter', 'https://shop.test/flour');
    expect(prompts).toHaveLength(1);
  });

  it('works without a model', async () => {
    const { tabs } = await sortTopics({
      tabs: [...open, tab(9, 'Small kitchen ideas', 'https://diy.test/kitchens')],
      saved: new Map(),
      compareTexts,
    });
    expect(tabs.at(-1)?.topic).toBe('Kitchen');
  });
});
