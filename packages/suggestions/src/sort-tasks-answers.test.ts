import { describe, expect, it } from 'vitest';
import type { ChoiceAnswer, Decide, Question } from '@tab-organiser/ai/decide';
import { compareTexts } from '@tab-organiser/ai/compare-texts';
import {
  applySavedTasks,
  pageKey,
  sortTasks,
  withAnswers,
  type SavedTasks,
  type TabSnapshot,
  type TaskAnswer,
  type TaskCard,
} from './index';

const RAMEN = tab(901, 'Ramen recipe', 'https://food.test/ramen');
const UDON = tab(902, 'Udon broth', 'https://noodles.test/udon');
const KYOTO = tab(903, 'Kyoto temples', 'https://travel.test/kyoto');
const BIKE = tab(904, 'Fix a puncture', 'https://bikes.test/puncture');

const SAVED: SavedTasks = new Map([
  [key(RAMEN), 'Noodles'],
  [key(UDON), 'Noodles'],
]);

function key({ url }: TabSnapshot): string {
  return pageKey(url) ?? '';
}

function tab(id: number, title: string, url: string, task?: string): TabSnapshot {
  const state = { pinned: false, audible: false, windowId: 1, isGrouped: false };
  return { id, title, url, ...state, ...(task && { task }) };
}

function answer({ url, title }: TabSnapshot, task: string | null, notTask?: string): TaskAnswer {
  return { url, title, task, ...(notTask && { notTask }) };
}

function card(name: string, state: Partial<TaskCard> = {}): TaskCard {
  return {
    id: name,
    name,
    namedBy: 'model',
    covers: '',
    sites: [],
    examples: [],
    notThis: '',
    lastUsedAt: 1,
    ...state,
  };
}

/** Records what each model is sent. Clef is always sure of its first option. */
function eagerModels() {
  const asked: { state: string; options: string[] }[] = [];
  const prompts: string[] = [];
  const decide = (async (state: string, questions: Record<string, Question>) => {
    const question = questions.task;
    if (question?.type !== 'choice') throw new Error('expected a choice question');
    asked.push({ state, options: Object.values(question.criteria) });
    const first: ChoiceAnswer = {
      type: 'choice',
      choice: 't1',
      probabilities: {},
      confidence: 1,
    };
    return { task: first };
  }) as Decide;
  async function ai(prompt: string): Promise<string> {
    prompts.push(prompt);
    return '{"groups":[{"name":"Wrong","tabs":[1,2]}]}';
  }
  return { decide, ai, asked, prompts };
}

describe('sortTasks with the user’s answers', () => {
  it('uses the answer over the saved task, and never asks a model about that page', async () => {
    const { decide, ai, asked, prompts } = eagerModels();
    const { tabs, found } = await sortTasks({
      tabs: [RAMEN, UDON, KYOTO],
      saved: SAVED,
      answers: [answer(UDON, 'Dinner'), answer(KYOTO, 'Japan')],
      decide,
      ai,
    });
    expect(tabs.map(({ task }) => task)).toEqual(['Noodles', 'Dinner', 'Japan']);
    expect([asked, prompts]).toEqual([[], []]);
    // The answers are kept apart, or a name the user gave would pass for a model's.
    expect(found.size).toBe(0);
  });

  it('keeps a page out of every task if the user said none fits, even if its words match', async () => {
    const more = tab(905, 'Ramen recipe', 'https://food.test/ramen/easy');
    const { decide, ai, asked, prompts } = eagerModels();
    const { tabs } = await sortTasks({
      tabs: [RAMEN, more],
      saved: SAVED,
      answers: [answer(more, null, 'Noodles')],
      compareTexts,
      decide,
      ai,
    });
    expect(tabs.map(({ task }) => task)).toEqual(['Noodles', undefined]);
    expect([asked, prompts]).toEqual([[], []]);
  });

  it('puts the next tab in the corrected task when its words clearly match', async () => {
    const next = tab(905, 'Kyoto temples opening times', 'https://other.test/kyoto');
    const { tabs } = await sortTasks({
      tabs: [KYOTO, next],
      saved: new Map(),
      answers: [answer(KYOTO, 'Japan')],
      compareTexts,
    });
    expect(tabs.map(({ task }) => task)).toEqual(['Japan', 'Japan']);
  });

  it('never gives the text model an answer, or a name only an answer has', async () => {
    const { ai, prompts } = eagerModels();
    const next = tab(905, 'Osaka street food', 'https://travel.test/osaka');
    await sortTasks({
      tabs: [KYOTO, RAMEN, UDON, next, BIKE],
      saved: SAVED,
      cards: [card('Holiday with Sam', { namedBy: 'user' }), card('Noodles')],
      answers: [answer(KYOTO, 'Holiday with Sam', 'Noodles'), answer(RAMEN, 'My dinners')],
      ai,
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('"Noodles"');
    expect(prompts[0]).not.toMatch(/Sam|My dinners|Kyoto/);
  });

  it('offers the text model a corrected task that a model named', async () => {
    const { ai, prompts } = eagerModels();
    await sortTasks({
      tabs: [KYOTO, RAMEN, BIKE],
      saved: new Map(),
      cards: [card('Japan trip')],
      answers: [answer(KYOTO, 'Japan trip')],
      ai,
    });
    expect(prompts[0]).toContain('"Japan trip"');
  });
});

describe('sortTasks: telling Clef about a correction', () => {
  const next = tab(905, 'Osaka street food', 'https://eat.test/osaka');

  it('gives the right card the latest page the user moved to it', async () => {
    const { decide, asked } = eagerModels();
    await sortTasks({
      tabs: [next],
      saved: new Map(),
      cards: [card('Japan', { covers: 'A trip' }), card('Noodles')],
      answers: [
        answer(RAMEN, 'Japan', 'Noodles'),
        answer(KYOTO, 'Japan', 'Noodles'),
        answer(UDON, 'Noodles'),
      ],
      decide,
    });
    expect(asked[0]?.options.slice(0, 2)).toEqual([
      'Japan. Covers: A trip. Also pages such as "Kyoto temples"',
      // Only a correction says something new.
      'Noodles',
    ]);
  });

  it('leaves out a page on a site kept from the AI', async () => {
    const { decide, asked } = eagerModels();
    await sortTasks({
      tabs: [next],
      saved: new Map(),
      cards: [card('Japan')],
      answers: [answer(KYOTO, 'Japan', 'Noodles')],
      unsentSites: ['travel.test'],
      decide,
    });
    expect(asked[0]?.options[0]).toBe('Japan');
  });
});

describe('withAnswers', () => {
  it('gives open tabs the task the user said, without a sort', () => {
    const known = withAnswers(SAVED, [answer(UDON, null), answer(KYOTO, 'Japan')]);
    const tabs = applySavedTasks([RAMEN, UDON, KYOTO], known);
    expect(tabs.map(({ task }) => task)).toEqual(['Noodles', undefined, 'Japan']);
  });
});
