import { isSameTask, type TaskCard } from '@tab-organiser/suggestions';
import type { ParkList } from '../park-list/park-list';
import type { Session, SessionList } from '../sessions/session-list';
import type { TaskMemory } from '../tab-groups/saved-tasks';
import type { AnswerList } from '../task-answers/answer-list';
import { withoutOldCards, type CardList } from './card-list';

/** What the user can write on a card. */
export type CardEdit = Pick<TaskCard, 'name' | 'covers' | 'notThis'>;

/** Everywhere the name of a task is kept. */
export type CardStores = {
  cards: CardList;
  savedTasks: Pick<TaskMemory, 'renameTask'>;
  answers: Pick<AnswerList, 'renameTask'>;
  sessions: Pick<SessionList, 'change'>;
  parkedTabs: Pick<ParkList, 'change'>;
  /** Renames the open tab groups with this name. */
  renameGroups(name: string, newName: string): Promise<void>;
};

/**
 * Saves the user's changes to a card. A new name goes everywhere the old one is, or the task would
 * split in two. Don't run it during a sort, which could save the old name again.
 */
export async function editCard(id: string, edit: CardEdit, stores: CardStores): Promise<void> {
  const name = edit.name.trim();
  if (!name) throw new Error('Give the task a name.');
  let oldName = name;
  await stores.cards.change((cards) => {
    if (cards.some((card) => card.id !== id && isSameTask(card.name, name))) {
      throw new Error(`Another task is already called ${name}.`);
    }
    return cards.map((card) => {
      if (card.id !== id) return card;
      oldName = card.name;
      return {
        ...card,
        name,
        covers: edit.covers.trim(),
        notThis: edit.notThis.trim(),
        isEdited: true,
        ...(name !== oldName && { namedBy: 'user' }),
      };
    });
  });
  if (name === oldName) return;
  await stores.savedTasks.renameTask(oldName, name, Date.now());
  await stores.answers.renameTask(oldName, name);
  await stores.sessions.change((sessions) =>
    sessions.map((session) => renameSession(session, id, oldName, name)),
  );
  await stores.renameGroups(oldName, name);
  await stores.parkedTabs.change((tabs) =>
    tabs.map((tab) => (isSameTask(tab.task, oldName) ? { ...tab, task: name } : tab)),
  );
}

/** Deletes a card and what is known about its pages, so they are sorted afresh. Sessions stay. */
export async function deleteCard(
  id: string,
  { cards, savedTasks, answers, sessions }: CardStores,
): Promise<void> {
  const card = (await cards.list()).find((each) => each.id === id);
  if (!card) return;
  // Pages first, so no page is ever left with a name whose card says to keep it private.
  await savedTasks.renameTask(card.name, undefined, Date.now());
  await answers.renameTask(card.name, undefined);
  // A session saved since the last sort has no card id yet, and would get a new card.
  await sessions.change((all) =>
    all.map((session) =>
      isSameTask(session.task, card.name) ? { ...session, cardId: id } : session,
    ),
  );
  await cards.change((all) => all.filter((each) => each.id !== id));
}

/** Deletes cards that are out of date, and forgets their pages. See `withoutOldCards`. */
export async function deleteOldCards(
  { cards, savedTasks }: Pick<CardStores, 'cards' | 'savedTasks'>,
  withSession: ReadonlySet<string>,
  now: number,
): Promise<void> {
  const all = await cards.list();
  const kept = new Set(withoutOldCards(all, withSession, now).map(({ id }) => id));
  const old = all.filter(({ id }) => !kept.has(id));
  if (old.length === 0) return;
  for (const { name } of old) await savedTasks.renameTask(name, undefined, now);
  await cards.change((current) => current.filter(({ id }) => !old.some((each) => each.id === id)));
}

function renameSession(session: Session, cardId: string, from: string, to: string): Session {
  if (session.cardId !== cardId && !isSameTask(session.task, from)) return session;
  return {
    ...session,
    name: isSameTask(session.name, from) ? to : session.name,
    task: to,
    pages: session.pages.map((page) =>
      page.group && isSameTask(page.group.title, from)
        ? { ...page, group: { ...page.group, title: to } }
        : page,
    ),
  };
}
