import { isSameTask, type TaskAnswer, type TaskCard } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

const KEEP_UNUSED_MS = 30 * 24 * 60 * 60_000;

const DAMAGED =
  'Your task cards are damaged, so nothing was sorted or changed. To start again, open Settings and click Delete saved tasks.';

/** The saved task cards. */
export type CardList = {
  /** Throws if any card can't be read, as its name might be one no AI may see. */
  list(): Promise<TaskCard[]>;
  /** Replaces the cards with what `edit` returns. Changes nothing if any card is damaged. */
  change(edit: (cards: TaskCard[]) => TaskCard[]): Promise<void>;
  /** Deletes every card, damaged or not. */
  clear(): Promise<void>;
};

/** Creates the card list on top of a store. */
export function createCardList(store: SharedValue): CardList {
  const list = async () => readCards(await store.get());
  return {
    list,
    change: (edit) => store.inTurn(async () => store.set(edit(await list()))),
    clear: () => store.inTurn(() => store.set([])),
  };
}

/** Drops cards 30 days after their last use. Those the user edited or that have a session stay. */
export function withoutOldCards(
  cards: readonly TaskCard[],
  withSession: ReadonlySet<string>,
  now: number,
): TaskCard[] {
  return cards.filter(
    ({ id, isEdited, lastUsedAt }) =>
      isEdited || withSession.has(id) || now - lastUsedAt < KEEP_UNUSED_MS,
  );
}

/** The ids of cards the user gave an answer about. Without its card, a corrected task is lost. */
export function cardsWithAnswers(
  cards: readonly TaskCard[],
  answers: readonly TaskAnswer[],
): string[] {
  return cards
    .filter(({ name }) => answers.some(({ task }) => isSameTask(task ?? '', name)))
    .map(({ id }) => id);
}

function readCards(stored: unknown): TaskCard[] {
  if (stored === undefined) return [];
  if (!Array.isArray(stored)) throw new Error(DAMAGED);
  const cards: unknown[] = stored;
  if (!cards.every(isCard)) throw new Error(DAMAGED);
  return cards;
}

function isCard(value: unknown): value is TaskCard {
  if (typeof value !== 'object' || value === null) return false;
  const card: Record<string, unknown> = { ...value };
  return (
    typeof card.id === 'string' &&
    typeof card.name === 'string' &&
    card.name.trim() !== '' &&
    (card.namedBy === 'model' || card.namedBy === 'user') &&
    typeof card.covers === 'string' &&
    typeof card.notThis === 'string' &&
    isTexts(card.sites) &&
    isTexts(card.examples) &&
    Number.isFinite(card.lastUsedAt) &&
    (card.timesAsked === undefined || Number.isInteger(card.timesAsked)) &&
    (card.isEdited === undefined || card.isEdited === true)
  );
}

function isTexts(value: unknown): boolean {
  return Array.isArray(value) && value.every((each) => typeof each === 'string');
}
