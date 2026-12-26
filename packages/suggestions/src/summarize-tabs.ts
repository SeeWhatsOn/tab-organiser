import type { Ai, ReplySchema } from '@tab-organiser/ai/ai-function';
import { askTwice } from './ask-twice';
import { isFilledText, readReplyObject } from './model-reply';
import { numberTabs } from './numbered-tabs';
import { createSiteMatcher } from './protected-sites';
import type { TabSnapshot } from './tab-snapshot';

/** Keeps the request within what a small model can handle. */
const MAX_TABS = 40;
const MAX_TITLE_LENGTH = 60;
const MAX_SUMMARY_LENGTH = 300;
const MAX_SENTENCES = 2;

/** What `summarizeTabs` needs. */
export type SummarizeTabsInput = {
  /** The tabs of one piece of work. */
  tabs: TabSnapshot[];
  ai: Ai;
  /** Sites whose pages must not reach the model. */
  unsentSites?: string[];
};

/** A name for a piece of work, and what the user was doing in one or two sentences. */
export type TabsSummary = { title: string; summary: string };

/**
 * Asks what the user was doing in these tabs, from their titles and addresses only. Undefined, with
 * nothing sent, if no tab may be sent. Throws if the model fails or its reply can't be read.
 */
export async function summarizeTabs({
  tabs,
  ai,
  unsentSites = [],
}: SummarizeTabsInput): Promise<TabsSummary | undefined> {
  const isUnsent = createSiteMatcher(unsentSites);
  const sendable = tabs
    .filter(({ url, incognito }) => !incognito && !isUnsent(url))
    .slice(0, MAX_TABS);
  if (sendable.length === 0) return undefined;

  const numbered = numberTabs(sendable);
  const prompt = [
    'These browser tabs belong to one piece of work. Give it a short title, and say what the user was doing in one or two short sentences, starting with "You were". Use only what the titles and addresses say. Do not say what the user found or decided. Do not mention tabs or numbers.',
    'Reply with JSON only, in this shape: {"title":"string","summary":"string"}',
    '',
    numbered.table,
  ].join('\n');

  function read(reply: string): TabsSummary {
    const { title, summary } = readReplyObject(reply);
    if (!isFilledText(title) || !isFilledText(summary)) {
      throw new Error('Model reply JSON did not have a title and a summary.');
    }
    return {
      title: tidy(numbered.withoutNumbers(title)).slice(0, MAX_TITLE_LENGTH),
      summary: firstSentences(tidy(numbered.withoutNumbers(summary))),
    };
  }

  return askTwice(ai, prompt, read, { replySchema: REPLY_SCHEMA });
}

const REPLY_SCHEMA: ReplySchema = {
  type: 'object',
  properties: {
    title: { type: 'string', maxLength: MAX_TITLE_LENGTH },
    summary: { type: 'string', maxLength: MAX_SUMMARY_LENGTH },
  },
  required: ['title', 'summary'],
  additionalProperties: false,
};

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function firstSentences(text: string): string {
  // The locale is left out, so the user's own is used.
  const sentences = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)];
  return sentences
    .slice(0, MAX_SENTENCES)
    .map(({ segment }) => segment)
    .join('')
    .trim()
    .slice(0, MAX_SUMMARY_LENGTH);
}
