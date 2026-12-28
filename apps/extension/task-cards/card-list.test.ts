import type { TaskCard } from '@tab-organiser/suggestions';
import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { SharedValue } from '../saved-values/saved-value';
import { createCardList, withoutOldCards } from './card-list';

const DAY = 24 * 3_600_000;
const NOW = Date.UTC(2026, 11, 27);

function fakeStore(initial?: unknown): SharedValue {
  return { ...fakeSavedValue(initial), inTurn: (change) => change() };
}

function card(name: string, state: Partial<TaskCard> = {}): TaskCard {
  return {
    id: `id-${name}`,
    name,
    namedBy: 'model',
    covers: 'Things',
    sites: ['a.test'],
    examples: ['A page'],
    notThis: '',
    lastUsedAt: NOW,
    ...state,
  };
}

describe('createCardList', () => {
  it('starts empty, and gives back what was saved', async () => {
    const cards = createCardList(fakeStore());
    expect(await cards.list()).toEqual([]);
    const saved = card('Bike', { timesAsked: 2, isEdited: true });
    await cards.change(() => [saved]);
    expect(await cards.list()).toEqual([saved]);
  });

  it.each([
    ['not a list', 'broken'],
    ['a card without a name', [card('Bike'), { ...card('Taxes'), name: '' }]],
    ['a card that does not say who named it', [{ ...card('Bike'), namedBy: undefined }]],
    ['sites that cannot be read', [{ ...card('Bike'), sites: [1] }]],
  ])('never saves over damaged cards: %s', async (_name, damaged) => {
    const store = fakeStore(damaged);
    const cards = createCardList(store);
    await expect(cards.list()).rejects.toThrow('damaged');
    await expect(cards.change(() => [])).rejects.toThrow('damaged');
    expect(await store.get()).toEqual(damaged);
  });

  it('can be cleared when damaged, so the user can start again', async () => {
    const cards = createCardList(fakeStore('broken'));
    await cards.clear();
    expect(await cards.list()).toEqual([]);
  });
});

describe('withoutOldCards', () => {
  it('drops a card 30 days after its last use, unless it was edited or has a session', () => {
    const lastUsedAt = NOW - 31 * DAY;
    const cards = [
      card('Recent', { lastUsedAt: NOW - 29 * DAY }),
      card('Old', { lastUsedAt }),
      card('Edited', { lastUsedAt, isEdited: true }),
      card('Saved', { lastUsedAt }),
    ];
    const kept = withoutOldCards(cards, new Set(['id-Saved']), NOW);
    expect(kept.map(({ name }) => name)).toEqual(['Recent', 'Edited', 'Saved']);
  });
});
