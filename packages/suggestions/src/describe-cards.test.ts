import { describe, expect, it } from 'vitest';
import { describeCards, type TaskCard } from './index';

function card(name: string, state: Partial<TaskCard> = {}): TaskCard {
  return {
    id: `id-${name}`,
    name,
    namedBy: 'model',
    covers: '',
    sites: ['food.test'],
    examples: [`${name} page`],
    notThis: '',
    lastUsedAt: 1,
    ...state,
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

async function stoppedAi(): Promise<string> {
  throw new Error('stopped');
}

describe('describeCards', () => {
  it('asks once for every card that does not say what it covers', async () => {
    const { ai, prompts } = fakeAi(
      '{"tasks":[{"task":1,"covers":"Cooking  noodles at home."},{"task":2,"covers":"Mending a bike"}]}',
    );
    const cards = [card('Noodles'), card('Taxes', { covers: 'Tax return' }), card('Bike')];
    expect(await describeCards({ cards, ai })).toEqual([
      { id: 'id-Noodles', covers: 'Cooking noodles at home', timesAsked: 1 },
      { id: 'id-Bike', covers: 'Mending a bike', timesAsked: 1 },
    ]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('Noodles page');
    expect(prompts[0]).not.toContain('Taxes');
  });

  it('never sends a name the user gave, a card with an unsent site, or what the user wrote', async () => {
    const { ai, prompts } = fakeAi('{"tasks":[{"task":1,"covers":"Mending a bike"}]}');
    await describeCards({
      cards: [
        card('My lunch spots', { namedBy: 'user' }),
        card('Money', { sites: ['my.bank.test'] }),
        card('Bike', { notThis: 'My own words' }),
      ],
      ai,
      unsentSites: ['bank.test'],
    });
    expect(prompts[0]).toContain('Bike');
    expect(prompts[0]).not.toMatch(/lunch|Money|own words/);
  });

  it('counts a card it got no answer for, and stops asking after three times', async () => {
    const { ai, prompts } = fakeAi('{"tasks":[]}');
    const cards = [card('Noodles', { timesAsked: 2 }), card('Bike', { timesAsked: 3 })];
    expect(await describeCards({ cards, ai })).toEqual([
      { id: 'id-Noodles', covers: '', timesAsked: 3 },
    ]);
    expect(prompts[0]).not.toContain('Bike');
  });

  it('counts a request that failed too, so it never throws', async () => {
    expect(await describeCards({ cards: [card('Noodles')], ai: stoppedAi })).toEqual([
      { id: 'id-Noodles', covers: '', timesAsked: 1 },
    ]);
  });

  it('sends nothing when every card is described', async () => {
    const { ai, prompts } = fakeAi();
    expect(await describeCards({ cards: [card('Bike', { covers: 'Bikes' })], ai })).toEqual([]);
    expect(prompts).toEqual([]);
  });
});
