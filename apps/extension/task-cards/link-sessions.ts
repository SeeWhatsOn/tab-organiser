import { isSameTask, updateCards, type TaskCard } from '@tab-organiser/suggestions';
import type { Session } from '../sessions/session-list';

/** The cards with any new ones, and the card id to save on each session that needs one. */
export type SessionLinks = { cards: TaskCard[]; cardIds: Map<string, string> };

/**
 * Finds the card of each saved task, so an open task and its session share one. Makes a card from
 * the session's pages if its task never had one. A group without a name has no card yet, because
 * its task is only the title of a page.
 */
export function linkSessions(
  sessions: readonly Session[],
  before: readonly TaskCard[],
  /** The task names that came from a model. */
  modelNames: readonly string[],
  newId: () => string,
): SessionLinks {
  let cards = [...before];
  const cardIds = new Map<string, string>();
  for (const { id, name, task, cardId, focus, needsTitle, pages, ...times } of sessions) {
    if (focus || needsTitle || !isSameTask(task, name)) continue;
    if (cards.some((card) => card.id === cardId)) continue;
    const findCard = () => cards.find((card) => isSameTask(card.name, name));
    if (!findCard() && cardId === undefined) {
      const tabs = pages.map(({ url, title }, index) => ({
        id: index,
        url,
        title,
        task: name,
        pinned: false,
        audible: false,
      }));
      const now = times.savedAt ?? times.createdAt;
      cards = updateCards({ cards, tabs, modelNames, now, newId });
    }
    const card = findCard();
    if (card) cardIds.set(id, card.id);
  }
  return { cards, cardIds };
}
