import type { TaskCard } from '@tab-organiser/suggestions';
import { describe, expect, it } from 'vitest';
import { createParkList } from '../park-list/park-list';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { SharedValue } from '../saved-values/saved-value';
import { createSessionList } from '../sessions/session-list';
import { createSavedTasks } from '../tab-groups/saved-tasks';
import { createAnswerList } from '../task-answers/answer-list';
import { createCardList } from './card-list';
import { deleteCard, deleteOldCards, editCard, type CardStores } from './edit-card';

const NOW = Date.UTC(2026, 11, 27);
const RAMEN = 'https://food.test/ramen';
const page = JSON.stringify(['https://food.test', '/ramen', [], '']);

function fakeStore(initial?: unknown): SharedValue {
  return { ...fakeSavedValue(initial), inTurn: (change) => change() };
}

function card(name: string): TaskCard {
  return {
    id: `id-${name}`,
    name,
    namedBy: 'model',
    covers: '',
    sites: [],
    examples: [],
    notThis: '',
    lastUsedAt: NOW,
  };
}

async function setUp() {
  const renamedGroups: [string, string][] = [];
  const stores = {
    cards: createCardList(fakeStore([card('Noodles'), card('Bike')])),
    savedTasks: createSavedTasks(fakeStore([{ page, task: 'Noodles', lastSeenAt: NOW }])),
    answers: createAnswerList(fakeStore([{ url: RAMEN, title: 'Ramen', task: 'Noodles' }])),
    sessions: createSessionList(fakeStore(), () => 's1'),
    parkedTabs: createParkList(
      fakeStore([{ url: RAMEN, title: 'Ramen', parkedAt: NOW, task: 'Noodles' }]),
    ),
    renameGroups: async (from: string, to: string) => void renamedGroups.push([from, to]),
  } satisfies CardStores;
  await stores.sessions.saveTask(
    {
      task: 'Noodles',
      name: 'Noodles',
      pages: [{ url: RAMEN, title: 'Ramen', group: { title: 'Noodles', color: 'blue' } }],
    },
    NOW,
  );
  return { stores, renamedGroups };
}

const edit = { name: 'Noodles', covers: 'Cooking', notThis: 'Restaurants' };

describe('editCard', () => {
  it('saves what the user wrote, and keeps a model’s name as the model’s', async () => {
    const { stores, renamedGroups } = await setUp();
    await editCard('id-Noodles', edit, stores);
    expect((await stores.cards.list())[0]).toEqual({ ...card('Noodles'), ...edit, isEdited: true });
    expect(renamedGroups).toEqual([]);
  });

  it('renames the task everywhere, so it never splits in two', async () => {
    const { stores, renamedGroups } = await setUp();
    await editCard('id-Noodles', { ...edit, name: ' My soups ' }, stores);
    expect((await stores.cards.list())[0]).toMatchObject({ name: 'My soups', namedBy: 'user' });
    expect([...(await stores.savedTasks.load(NOW)).values()]).toEqual(['My soups']);
    expect(await stores.answers.list()).toEqual([{ url: RAMEN, title: 'Ramen', task: 'My soups' }]);
    expect((await stores.sessions.list())[0]).toMatchObject({
      name: 'My soups',
      task: 'My soups',
      // Opening the session again would bring back the old name otherwise.
      pages: [{ group: { title: 'My soups' } }],
    });
    expect(renamedGroups).toEqual([['Noodles', 'My soups']]);
    expect((await stores.parkedTabs.list([]))[0]?.task).toBe('My soups');
  });

  it('refuses an empty name, or the name of another card', async () => {
    const { stores } = await setUp();
    await expect(editCard('id-Noodles', { ...edit, name: ' ' }, stores)).rejects.toThrow('name');
    await expect(editCard('id-Noodles', { ...edit, name: 'bike' }, stores)).rejects.toThrow(
      'Another task',
    );
    expect((await stores.cards.list())[0]?.name).toBe('Noodles');
  });
});

describe('deleteCard', () => {
  it('forgets the task of its pages too, but keeps the session', async () => {
    const { stores } = await setUp();
    await deleteCard('id-Noodles', stores);
    expect((await stores.cards.list()).map(({ name }) => name)).toEqual(['Bike']);
    expect((await stores.savedTasks.load(NOW)).size).toBe(0);
    expect(await stores.answers.list()).toEqual([]);
    expect((await stores.sessions.list())[0]?.pages).toHaveLength(1);
  });

  it('notes the deleted card on its session, so none is made from it again', async () => {
    const { stores } = await setUp();
    await deleteCard('id-Noodles', stores);
    expect((await stores.sessions.list())[0]?.cardId).toBe('id-Noodles');
  });
});

describe('deleteOldCards', () => {
  const later = NOW + 31 * 24 * 3_600_000;

  it('forgets the pages of an old card too, so its name can never pass for a model’s', async () => {
    const { stores } = await setUp();
    // The page is still open, now in a group of another task.
    await stores.savedTasks.save(new Map([[page, 'Noodles']]), [], later);
    await deleteOldCards(stores, new Set(['id-Bike']), later);
    expect((await stores.cards.list()).map(({ name }) => name)).toEqual(['Bike']);
    expect((await stores.savedTasks.load(later)).size).toBe(0);
  });
});
