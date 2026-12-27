import type { Ai, ReplySchema } from '@tab-organiser/ai/ai-function';
import { askTwice } from './ask-twice';
import { asId, isFilledText, isRecord, readReplyList } from './model-reply';
import { keptFromTextModel, type TaskCard } from './task-cards';

/** Keeps the request within what a small model can handle. The rest wait for the next sort. */
const MAX_CARDS = 10;
const MAX_COVERS_LENGTH = 120;
/** How often a card is sent before giving up on it. */
const MAX_TIMES_ASKED = 3;

/** What `describeCards` needs. */
export type DescribeCardsInput = {
  cards: readonly TaskCard[];
  ai: Ai;
  /** Sites whose cards must not reach the model. */
  unsentSites?: string[];
};

/** What to save on a card that was asked about. `covers` is empty if there was no answer. */
export type CardAnswer = Required<Pick<TaskCard, 'id' | 'covers' | 'timesAsked'>>;

/**
 * Asks the text model what each task covers, for cards that don't say yet, in one request. Cards
 * the user named are left out. Never throws, because sorting works without it.
 */
export async function describeCards({
  cards,
  ai,
  unsentSites = [],
}: DescribeCardsInput): Promise<CardAnswer[]> {
  const isKept = keptFromTextModel(cards, unsentSites);
  const asked = cards
    .filter(
      ({ name, covers, examples, timesAsked = 0 }) =>
        !covers && examples.length > 0 && timesAsked < MAX_TIMES_ASKED && !isKept(name),
    )
    .toSorted((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, MAX_CARDS);
  if (asked.length === 0) return [];
  const prompt = [
    'Each line is a task someone is doing in their browser, with titles of some of its pages. For each task, say in one short phrase what kind of pages belong in it. Be a little broader than the pages listed, but do not add other subjects.',
    'Reply with JSON only, in this shape: {"tasks":[{"task":1,"covers":"string"}]}',
    '',
    ...asked.map(
      ({ name, examples }, index) =>
        `${index + 1}: ${name}. Pages: ${examples.map((title) => JSON.stringify(title)).join(', ')}`,
    ),
  ].join('\n');
  const answers = await askTwice(ai, prompt, readAnswers, {
    replySchema: replySchema(asked.length),
  }).catch(() => new Map<number, string>());
  return asked.map(({ id, timesAsked = 0 }, index) => ({
    id,
    covers: answers.get(index + 1) ?? '',
    timesAsked: timesAsked + 1,
  }));
}

/** What each task covers, by its number in the prompt. */
function readAnswers(reply: string): Map<number, string> {
  const answers = new Map<number, string>();
  for (const answer of readReplyList(reply, 'tasks')) {
    if (!isRecord(answer) || !isFilledText(answer.covers)) continue;
    const number = asId(answer.task);
    const covers = answer.covers.replace(/\s+/g, ' ').trim().slice(0, MAX_COVERS_LENGTH);
    // Without the full stop, because more is added after it for the decision model.
    if (number !== undefined) answers.set(number, covers.replace(/\.$/, ''));
  }
  return answers;
}

// Every list and text has a limit, so a small model can't go on and on.
function replySchema(cardCount: number): ReplySchema {
  return {
    type: 'object',
    properties: {
      tasks: {
        type: 'array',
        maxItems: cardCount,
        items: {
          type: 'object',
          properties: {
            task: { type: 'integer', minimum: 1, maximum: cardCount },
            covers: { type: 'string', maxLength: MAX_COVERS_LENGTH },
          },
          required: ['task', 'covers'],
          additionalProperties: false,
        },
      },
    },
    required: ['tasks'],
    additionalProperties: false,
  };
}
