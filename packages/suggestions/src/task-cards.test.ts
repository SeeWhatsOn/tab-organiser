import { describe, expect, it } from 'vitest';
import { updateCards, type TabSnapshot, type TaskCard } from './index';

const NOW = Date.UTC(2026, 11, 26, 12);
const HOUR = 3_600_000;

function tab(
  id: number,
  title: string,
  url: string,
  state: Partial<TabSnapshot> = {},
): TabSnapshot {
  return { id, title, url, pinned: false, audible: false, windowId: 1, isGrouped: false, ...state };
}

function card(name: string, state: Partial<TaskCard> = {}): TaskCard {
  return {
    id: `id-${name}`,
    name,
    namedBy: 'model',
    covers: '',
    sites: [],
    examples: [],
    notThis: '',
    lastUsedAt: NOW - HOUR,
    ...state,
  };
}

function update(tabs: TabSnapshot[], cards: TaskCard[] = [], modelNames = ['Noodles']) {
  let made = 0;
  return updateCards({ cards, tabs, modelNames, now: NOW, newId: () => `new-${(made += 1)}` });
}

describe('updateCards', () => {
  it('makes a card for an open task, with its sites and a few examples', () => {
    const tabs = [
      tab(901, 'Ramen recipe', 'https://food.test/ramen', { task: 'Noodles' }),
      tab(902, 'Udon broth', 'https://www.noodles.test/udon', { task: 'Noodles' }),
      tab(903, 'Fix a puncture', 'https://bikes.test/puncture'),
    ];
    expect(update(tabs)).toEqual([
      {
        id: 'new-1',
        name: 'Noodles',
        namedBy: 'model',
        covers: '',
        sites: ['food.test', 'noodles.test'],
        examples: ['Ramen recipe', 'Udon broth'],
        notThis: '',
        lastUsedAt: NOW,
      },
    ]);
  });

  it('keeps pages the user moved to a task out of its examples, as the text model reads those', () => {
    const tabs = [
      tab(911, 'Ramen recipe', 'https://food.test/ramen', { task: 'Noodles' }),
      tab(912, 'My diary', 'https://diary.test/me', { task: 'Noodles' }),
      tab(913, 'Udon', 'https://food.test/udon', { task: 'Noodles' }),
    ];
    const answers = [
      { url: 'https://diary.test/me', title: 'My diary', task: 'Noodles', notTask: 'Work' },
      { url: 'https://food.test/udon', title: 'Udon', task: 'Noodles' },
    ];
    const input = { cards: [], tabs, modelNames: ['Noodles'], now: NOW, newId: () => 'new' };
    const [made] = updateCards({ ...input, answers });
    expect(made?.examples).toEqual(['Ramen recipe', 'Udon']);
    expect(made?.sites).toContain('diary.test');
  });

  it('takes a page the user moved off the card of its old task, open or not', () => {
    const answers = [
      { url: 'https://diary.test/me', title: ' My diary', task: 'Home', notTask: 'Noodles' },
      { url: 'https://diary.test/b', title: 'Old diary', task: null, notTask: 'Trip' },
    ];
    const cards = [
      card('Noodles', { examples: ['My diary', 'Udon'] }),
      card('Trip', { examples: ['Old diary', 'Kyoto'] }),
    ];
    const tabs = [tab(921, 'Ramen recipe', 'https://food.test/ramen', { task: 'Noodles' })];
    const input = { cards, tabs, modelNames: [], now: NOW, newId: () => 'new' };
    const examples = updateCards({ ...input, answers }).map((each) => each.examples);
    expect(examples).toEqual([['Ramen recipe', 'Udon'], ['Kyoto']]);
  });

  it('writes what a new task covers on its card, but never over what is there', () => {
    const covers = new Map([['Noodles', 'Cooking noodles']]);
    const tabs = [tab(901, 'Ramen recipe', 'https://food.test/ramen', { task: 'Noodles' })];
    const input = { tabs, modelNames: ['Noodles'], covers, now: NOW, newId: () => 'new' };
    expect(updateCards({ ...input, cards: [] })[0]?.covers).toBe('Cooking noodles');
    const saved = card('Noodles', { covers: 'Dinner' });
    expect(updateCards({ ...input, cards: [saved] })[0]?.covers).toBe('Dinner');
  });

  it('adds to the card a task already has, and keeps what was written on it', () => {
    const saved = card('Noodles', {
      covers: 'Cooking noodles',
      notThis: 'Restaurants',
      sites: ['food.test'],
      examples: ['Ramen recipe'],
    });
    const [updated, ...others] = update(
      [tab(901, 'Udon broth', 'https://udon.test/broth', { task: 'noodles' })],
      [saved],
    );
    expect(others).toEqual([]);
    expect(updated).toEqual({
      ...saved,
      sites: ['food.test', 'udon.test'],
      examples: ['Udon broth', 'Ramen recipe'],
      lastUsedAt: NOW,
    });
  });

  it('notes that the user named a task no model named', () => {
    const tabs = [tab(901, 'Ramen shop', 'https://shops.test/ramen', { task: 'My lunch spots' })];
    expect(update(tabs)[0]?.namedBy).toBe('user');
  });

  it('never puts an incognito tab, or a page that is not on the web, on a card', () => {
    const tabs = [
      tab(901, 'Secret', 'https://secret.test/', { task: 'Noodles', incognito: true }),
      tab(902, 'Settings', 'chrome://settings', { task: 'Noodles' }),
    ];
    expect(update(tabs)).toEqual([]);
  });

  it('keeps every site, so a protected one is always noticed, but only a few examples', () => {
    const tabs = Array.from({ length: 30 }, (_, index) =>
      tab(1000 + index, `Page ${index}`, `https://site${index}.test/`, { task: 'Noodles' }),
    );
    const [made] = update(tabs);
    expect(made?.sites).toHaveLength(30);
    expect(made?.examples).toHaveLength(5);
  });

  it('leaves the cards of tasks that are not open as they are', () => {
    const saved = card('Taxes');
    expect(update([], [saved])).toEqual([saved]);
  });
});
