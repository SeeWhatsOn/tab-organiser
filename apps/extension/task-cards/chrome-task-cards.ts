import type { Ai } from '@tab-organiser/ai';
import {
  describeCards,
  isSameTask,
  updateCards,
  type UpdateCardsInput,
} from '@tab-organiser/suggestions';
import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { sessionList } from '../sessions/chrome-sessions';
import { savedTasks } from '../tab-groups/chrome-saved-tasks';
import { dailyQuestion, taskAnswers } from '../task-answers/chrome-task-answers';
import { createCardList } from './card-list';
import { deleteCard, deleteOldCards, editCard, type CardEdit, type CardStores } from './edit-card';
import { linkSessions } from './link-sessions';

/** The key in `chrome.storage.local`, for noticing changes. */
const CARDS_KEY = 'taskCards';

/** The saved task cards. Works in every page and the service worker. */
export const taskCards = createCardList(chromeSharedValue('local', CARDS_KEY));

const stores: CardStores = {
  cards: taskCards,
  savedTasks,
  answers: taskAnswers,
  sessions: sessionList,
  async renameGroups(name, newName) {
    for (const { id, title } of await browser.tabGroups.query({})) {
      if (isSameTask(title, name)) await browser.tabGroups.update(id, { title: newName });
    }
  },
};

/**
 * Notes sorted tabs on the cards of their tasks, and gives saved sessions the same cards.
 * `modelNames` are the task names that came from a model. Call it while holding the sort's lock.
 */
export async function noteSortedTabs({
  tabs,
  modelNames,
  covers,
  now,
}: Pick<UpdateCardsInput, 'tabs' | 'covers' | 'now'> & { modelNames: string[] }): Promise<void> {
  // If they are damaged, the cards still get the open tabs, but none is old enough to delete.
  const sessions = await sessionList.list().catch(() => undefined);
  let cardIds = new Map<string, string>();
  await taskCards.change((before) => {
    const noted = updateCards({ cards: before, tabs, modelNames, covers, now, newId });
    if (!sessions) return noted;
    const linked = linkSessions(sessions, noted, modelNames, newId);
    cardIds = linked.cardIds;
    return linked.cards;
  });
  if (!sessions) return;
  const inUse = sessions.flatMap(({ id, cardId }) => cardIds.get(id) ?? cardId ?? []);
  // Without its card, a task the user corrected would be lost.
  const answers = await taskAnswers.list();
  const answered = (await taskCards.list()).filter(({ name }) =>
    answers.some(({ task }) => isSameTask(task ?? '', name)),
  );
  await deleteOldCards(stores, new Set([...inUse, ...answered.map(({ id }) => id)]), now);
  if (cardIds.size === 0) return;
  await sessionList.change((all) =>
    all.map((session) => {
      const cardId = cardIds.get(session.id);
      return cardId === undefined ? session : { ...session, cardId };
    }),
  );
}

/** Asks the text model what tasks cover, for cards that don't say. One request at a time. */
export async function describeTaskCards(ai: Ai, unsentSites: string[]): Promise<void> {
  await navigator.locks.request('describeTaskCards', { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    const cards = await taskCards.list();
    const answers = new Map(
      (await describeCards({ cards, ai, unsentSites })).map((answer) => [answer.id, answer]),
    );
    if (answers.size === 0) return;
    await taskCards.change((current) =>
      // The user may have written on it since, and that stays.
      current.map((card) => (card.covers ? card : { ...card, ...answers.get(card.id) })),
    );
  });
}

/** Saves the user's changes to a card. Waits for a sort that is running. */
export function editTaskCard(id: string, edit: CardEdit): Promise<void> {
  return betweenSorts(() => editCard(id, edit, stores));
}

/** Deletes a card, so its open tabs are sorted again. Waits for a sort that is running. */
export function deleteTaskCard(id: string): Promise<void> {
  return betweenSorts(() => deleteCard(id, stores));
}

/** Deletes everything that is saved about tasks. Sessions stay. Waits for a sort that is running. */
export function deleteAllTasks(): Promise<void> {
  return betweenSorts(async () => {
    // Pages first, so no page is ever left with a name whose card says to keep it private.
    await savedTasks.clear();
    await taskAnswers.clear();
    await dailyQuestion.forgetTasks();
    await taskCards.clear();
  });
}

/** Calls back when cards change, from any page or the service worker. Returns a way to stop. */
export function onTaskCardsChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && CARDS_KEY in changes) callback();
  }
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

function newId(): string {
  return crypto.randomUUID();
}

/** Uses the lock of `sortOpenTabs`, because a sort could save an old name again. */
async function betweenSorts(change: () => Promise<void>): Promise<void> {
  await navigator.locks.request('sortTasks', change);
}
