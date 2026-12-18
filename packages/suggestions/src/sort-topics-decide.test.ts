import { describe, expect, it } from 'vitest';
import type { ChoiceAnswer, Decide, Question } from '@tab-organiser/ai/decide';
import { pageKey, sortTopics, type SavedTopics, type TabSnapshot } from './index';

const RAMEN = tab(901, 'Ramen recipe', 'https://food.test/ramen?token=secret#steps');
const UDON = tab(902, 'Udon broth', 'https://noodles.test/udon');
const KYOTO = tab(903, 'Kyoto temple opening hours', 'https://travel.test/kyoto');
const BIKE = tab(904, 'Fix a puncture', 'https://bikes.test/puncture');

// RAMEN and UDON are already in the model-named topic "Noodles".
const SAVED: SavedTopics = new Map([
  [key(RAMEN), 'Noodles'],
  [key(UDON), 'Noodles'],
]);

function key({ url }: TabSnapshot): string {
  return pageKey(url) ?? '';
}

function tab(
  id: number,
  title: string,
  url: string,
  state: Partial<TabSnapshot> = {},
): TabSnapshot {
  return { id, title, url, pinned: false, audible: false, windowId: 1, isGrouped: false, ...state };
}

type Asked = { state: string; criteria: Readonly<Record<string, string>> };

/** A fake Clef that picks the option whose description is `pick`, as sure as `confidence`. */
function fakeClef(pick: (asked: Asked) => string, confidence = 0.9) {
  const asked: Asked[] = [];
  const decide = (async (state: string, questions: Record<string, Question>) => {
    const question = questions.task;
    if (question?.type !== 'choice') throw new Error('expected a choice question');
    const one = { state, criteria: question.criteria };
    asked.push(one);
    const wanted = pick(one);
    const choice = Object.entries(question.criteria).find(([, text]) => text === wanted)?.[0];
    const answer: ChoiceAnswer = {
      type: 'choice',
      choice: choice ?? 'none',
      probabilities: {},
      confidence,
    };
    return { task: answer };
  }) as Decide;
  return { decide, asked };
}

/** A text model that must not be asked. */
async function noTextModel(): Promise<string> {
  throw new Error('the text model was asked');
}

describe('sortTopics with a decision model', () => {
  it('puts a new tab in the open task it fits, without the text model', async () => {
    const { decide, asked } = fakeClef(() => 'Noodles');
    const ramenSoup = tab(905, 'Ramen soup', 'https://soup.test/ramen');

    const { tabs, found } = await sortTopics({
      tabs: [RAMEN, UDON, ramenSoup],
      saved: SAVED,
      decide,
      ai: noTextModel,
    });

    expect(tabs.map(({ topic }) => topic)).toEqual(['Noodles', 'Noodles', 'Noodles']);
    expect(found.get(key(ramenSoup))).toBe('Noodles');
    expect(asked).toEqual([
      {
        state: 'A new browser tab was opened: Ramen soup (soup.test/ramen)',
        criteria: { t1: 'Noodles', none: 'None of these: a new task' },
      },
    ]);
  });

  it('leaves a tab it is unsure about for the text model', async () => {
    const { decide } = fakeClef(() => 'Noodles', 0.3);
    const prompts: string[] = [];
    const { found } = await sortTopics({
      tabs: [RAMEN, UDON, KYOTO],
      saved: SAVED,
      decide,
      ai: async (prompt) => {
        prompts.push(prompt);
        return '{"groups":[]}';
      },
    });
    expect(found.get(key(KYOTO))).toEqual({ timesSent: 1 });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('Kyoto temple opening hours');
  });

  it('leaves a tab that fits no task for the text model to name', async () => {
    const { decide } = fakeClef(() => 'None of these: a new task');
    const prompts: string[] = [];
    await sortTopics({
      tabs: [RAMEN, UDON, KYOTO, BIKE],
      saved: SAVED,
      decide,
      ai: async (prompt) => {
        prompts.push(prompt);
        return '{"groups":[]}';
      },
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('Kyoto');
    expect(prompts[0]).toContain('Fix a puncture');
  });

  it('sorts nothing and says what to fix when the decision model fails', async () => {
    const decide = (async () => {
      throw new Error("Can't reach http://localhost:11434/v1. Check that Ollama is running.");
    }) as Decide;
    const { ai, found } = await sortTopics({
      tabs: [RAMEN, UDON, KYOTO, BIKE],
      saved: SAVED,
      decide,
      ai: noTextModel,
    });
    expect(ai).toEqual({
      state: 'failed',
      message: "Can't reach http://localhost:11434/v1. Check that Ollama is running.",
    });
    expect(found.size).toBe(0);
  });

  it('offers 25 tasks at most, because Clef takes 26 options with "none"', async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      tab(1000 + index, `Page ${index}`, `https://many.test/${index}`),
    );
    const saved: SavedTopics = new Map(many.map((each, index) => [key(each), `Task ${index}`]));
    const { decide, asked } = fakeClef(() => 'Task 3');
    await sortTopics({ tabs: [...many, KYOTO], saved, decide });
    expect(Object.keys(asked[0]?.criteria ?? {})).toHaveLength(26);
  });

  it('never sends incognito tabs, pages on sites kept from the AI, or group names the user typed', async () => {
    const { decide, asked } = fakeClef(() => 'Noodles');
    const grouped = tab(906, 'Ramen shop', 'https://shops.test/ramen', { topic: 'My lunch spots' });
    await sortTopics({
      tabs: [
        RAMEN,
        UDON,
        grouped,
        tab(907, 'Secret noodles', 'https://private.test/noodles', { incognito: true }),
        tab(908, 'Bank noodles', 'https://bank.test/noodles'),
      ],
      saved: SAVED,
      decide,
      unsentSites: ['bank.test'],
    });
    const sent = JSON.stringify(asked);
    expect(sent).not.toContain('Secret');
    expect(sent).not.toContain('Bank');
    expect(sent).not.toContain('My lunch spots');
  });

  it('asks nothing when there is no task to pick from yet, and leaves the tabs for the text model', async () => {
    const { decide, asked } = fakeClef(() => 'Noodles');
    const prompts: string[] = [];
    await sortTopics({
      tabs: [KYOTO, BIKE],
      saved: new Map(),
      decide,
      ai: async (prompt) => {
        prompts.push(prompt);
        return '{"groups":[]}';
      },
    });
    expect(asked).toEqual([]);
    expect(prompts).toHaveLength(1);
  });
});
