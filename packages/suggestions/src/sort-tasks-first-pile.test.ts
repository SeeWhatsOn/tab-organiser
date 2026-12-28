import { describe, expect, it } from 'vitest';
import type { ChoiceAnswer, Decide, Question } from '@tab-organiser/ai/decide';
import {
  pageKey,
  sortTasks,
  type SavedTasks,
  type SortTasksInput,
  type TabSnapshot,
  type TaskCard,
} from './index';

/** 30 tabs: every even one is about noodles, and every odd one about bikes. */
const PILE = Array.from({ length: 30 }, (_, index) => {
  const subject = index % 2 === 0 ? 'Noodles' : 'Bikes';
  return tab(900 + index, `${subject} page ${index}`, `https://site${index}.test/page`);
});

function tab(id: number, title: string, url: string): TabSnapshot {
  return { id, title, url, pinned: false, audible: false, windowId: 1, isGrouped: false };
}

function key({ url }: TabSnapshot): string {
  return pageKey(url) ?? '';
}

/** A fake Clef that puts a tab in the task its title starts with, unless `isUnsure` says so. */
function fakeClef(isUnsure: (state: string) => boolean = () => false) {
  const asked: { state: string; options: string[] }[] = [];
  const decide = (async (state: string, questions: Record<string, Question>) => {
    const question = questions.task;
    if (question?.type !== 'choice') throw new Error('expected a choice question');
    asked.push({ state, options: Object.values(question.criteria) });
    const choice = Object.entries(question.criteria).find(([, text]) =>
      state.includes(`opened: ${text.split('.')[0]}`),
    )?.[0];
    const answer: ChoiceAnswer = {
      type: 'choice',
      choice: choice ?? 'none',
      probabilities: {},
      confidence: isUnsure(state) ? 0.2 : 0.9,
    };
    return { task: answer };
  }) as Decide;
  return { decide, asked };
}

/** A fake text model that groups the tabs it is shown by the first word of their title. */
function fakeTextModel() {
  const prompts: string[] = [];
  async function ai(prompt: string): Promise<string> {
    prompts.push(prompt);
    if (prompt.includes('"covers"')) {
      const lines = [...prompt.matchAll(/^(\d+): (\w+)\. Pages/gm)];
      return JSON.stringify({
        tasks: lines.map(([, task, name]) => ({ task: Number(task), covers: `All of ${name}` })),
      });
    }
    const groups = new Map<string, number[]>();
    for (const [, number, name = ''] of prompt.matchAll(/^(\d+): (\w+) page/gm)) {
      groups.set(name, [...(groups.get(name) ?? []), Number(number)]);
    }
    return JSON.stringify({ groups: [...groups].map(([name, tabs]) => ({ name, tabs })) });
  }
  return { ai, prompts };
}

/** The titles in a prompt that lists tabs. */
function titlesIn(prompt = ''): string[] {
  return [...prompt.matchAll(/^\d+: (.+?) \(/gm)].map(([, title = '']) => title);
}

const START = { tabs: PILE, saved: new Map() as SavedTasks, startWithSample: true };

describe('sortTasks: the first pile', () => {
  it('names tasks from a sample spread over the tabs, and lets Clef file the rest', async () => {
    const { decide, asked } = fakeClef();
    const { ai, prompts } = fakeTextModel();
    const { tabs, found, ai: outcome } = await sortTasks({ ...START, decide, ai });

    const sample = titlesIn(prompts[0]);
    expect(sample).toHaveLength(20);
    expect(sample.some((title) => title.endsWith(' 28') || title.endsWith(' 29'))).toBe(true);
    expect(asked).toHaveLength(10);
    expect(outcome).toEqual({ state: 'done' });
    expect(tabs.every(({ title, task }) => task !== undefined && title.startsWith(task))).toBe(
      true,
    );
    expect(found.size).toBe(30);
  });

  it('tells Clef what each new task covers, and returns it for the cards', async () => {
    const { decide, asked } = fakeClef();
    const { covers } = await sortTasks({ ...START, decide, ai: fakeTextModel().ai });
    expect(asked[0]?.options).toEqual([
      'Noodles. Covers: All of Noodles',
      'Bikes. Covers: All of Bikes',
      'None of these: a new task',
    ]);
    expect(covers).toEqual(
      new Map([
        ['Noodles', 'All of Noodles'],
        ['Bikes', 'All of Bikes'],
      ]),
    );
  });

  it('sends what Clef is unsure about back to the text model in one request', async () => {
    const { decide, asked } = fakeClef((state) => state.includes('Bikes'));
    const { ai, prompts } = fakeTextModel();
    const { found } = await sortTasks({ ...START, decide, ai });
    const unsure = asked.filter(({ state }) => state.includes('Bikes'));
    // The sample, what the tasks cover, and the leftovers.
    expect(prompts).toHaveLength(3);
    expect(titlesIn(prompts[2])).toHaveLength(unsure.length);
    // With the names, a real model hardly named any new tasks. Clef has already tried them.
    expect(prompts[2]).not.toContain('already exist');
    expect([...found.values()].filter((task) => task === 'Bikes')).toHaveLength(15);
  });

  it('sends a sampled tab that fitted no task again with the leftovers', async () => {
    const lone = tab(990, 'Lone page 1', 'https://lone.test/');
    const { decide } = fakeClef((state) => state.includes('Bikes'));
    const { ai, prompts } = fakeTextModel();
    const { found } = await sortTasks({ ...START, tabs: [lone, ...PILE], decide, ai });
    expect(titlesIn(prompts[0])).toContain('Lone page 1');
    expect(titlesIn(prompts[2])).toContain('Lone page 1');
    expect(found.get(key(lone))).toEqual({ timesSent: 2 });
  });

  it('stops and says what to fix if Clef fails, and keeps the tasks it had found', async () => {
    const { ai, prompts } = fakeTextModel();
    const saved: SavedTasks[] = [];
    const decide = (async () => {
      throw new Error('Check that Ollama is running.');
    }) as Decide;
    const { ai: outcome, found } = await sortTasks({
      ...START,
      decide,
      ai,
      onFound: async (part) => void saved.push(part),
    });
    expect(outcome).toEqual({ state: 'failed', message: 'Check that Ollama is running.' });
    expect(prompts).toHaveLength(2);
    // Saved, so the next sort doesn't send the sample again.
    expect(found.size).toBe(20);
    expect(saved).toHaveLength(1);
  });

  it.each([
    ['there is a card already', { cards: [card('Trips')] }],
    ['the tabs fit in the sample', { tabs: PILE.slice(0, 20) }],
    ['it is not asked to', { startWithSample: false }],
  ])('sends all the tabs to the text model when %s', async (_, change: Partial<SortTasksInput>) => {
    const { decide } = fakeClef(() => true);
    const { ai, prompts } = fakeTextModel();
    const { covers } = await sortTasks({ ...START, ...change, decide, ai });
    expect(prompts).toHaveLength(1);
    expect(titlesIn(prompts[0])).toHaveLength((change.tabs ?? PILE).length);
    expect(covers.size).toBe(0);
  });
});

function card(name: string): TaskCard {
  return {
    id: name,
    name,
    namedBy: 'model',
    covers: '',
    sites: [],
    examples: [],
    notThis: '',
    lastUsedAt: 1,
  };
}
