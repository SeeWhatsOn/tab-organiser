import type { TaskCard } from '@tab-organiser/suggestions';
import { describe, expect, it } from 'vitest';
import type { Session } from '../sessions/session-list';
import { linkSessions } from './link-sessions';

const noodles: TaskCard = {
  id: 'card-1',
  name: 'Noodles',
  namedBy: 'model',
  covers: '',
  sites: [],
  examples: [],
  notThis: '',
  lastUsedAt: 5,
};

function session(state: Partial<Session> = {}): Session {
  return {
    id: 's1',
    name: 'Noodles',
    summary: '',
    createdAt: 1,
    task: 'Noodles',
    pages: [{ url: 'https://food.test/ramen', title: 'Ramen recipe' }],
    ...state,
  };
}

function link(sessions: Session[], cards: TaskCard[] = [], modelNames: string[] = []) {
  return linkSessions(sessions, cards, modelNames, () => 'new-card');
}

describe('linkSessions', () => {
  it('gives a session the card its task already has', () => {
    expect(link([session()], [noodles])).toEqual({
      cards: [noodles],
      cardIds: new Map([['s1', 'card-1']]),
    });
  });

  it('makes a card from the pages of a session whose task has none', () => {
    const { cards, cardIds } = link([session({ savedAt: 9 })]);
    expect(cards).toEqual([
      {
        ...noodles,
        id: 'new-card',
        // Nothing says who chose the name, so it is treated as the user's.
        namedBy: 'user',
        sites: ['food.test'],
        examples: ['Ramen recipe'],
        lastUsedAt: 9,
      },
    ]);
    expect(cardIds).toEqual(new Map([['s1', 'new-card']]));
  });

  it('knows a name that a model gave', () => {
    expect(link([session()], [], ['Noodles']).cards[0]?.namedBy).toBe('model');
  });

  it('links a session again when its task got a new card after the old one was deleted', () => {
    const { cardIds } = link([session({ cardId: 'gone' })], [noodles]);
    expect(cardIds).toEqual(new Map([['s1', 'card-1']]));
  });

  it.each([
    ['a session that was linked before, so a deleted card stays deleted', { cardId: 'gone' }],
    ['a focus', { focus: { startedAt: 1 } }],
    ['a session without a task', { task: undefined }],
    ['a session that still needs a name', { needsTitle: true as const }],
    ['a session whose group had no name, so its task is a page title', { name: 'Ramen night' }],
  ])('leaves out %s', (_name, state) => {
    expect(link([session(state)])).toEqual({ cards: [], cardIds: new Map() });
  });
});
