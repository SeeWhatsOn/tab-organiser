import type { ReplySchema } from '@tab-organiser/ai/ai-function';
import { isFilledText, isRecord, readReplyList } from './model-reply';
import { numberTabs } from './numbered-tabs';
import type { TabSnapshot } from './tab-snapshot';

const MAX_TOPICS = 10;
const MAX_NAME_LENGTH = 40;
const MAX_PATH_LENGTH = 60;

/** One request to sort tabs into topics, and how to read its reply. */
export type TopicQuestion = {
  prompt: string;
  replySchema: ReplySchema;
  /** Reads each tab's topic. Tabs the model left out aren't in it. Throws if it can't be read. */
  read(reply: string): Map<TabSnapshot, string>;
};

/**
 * Builds the request. `openTopics` are the topics other open tabs already have. Tested on Gemini
 * Nano: one line per tab worked better than a table, above all for pages that share a site.
 */
export function askForTopics(tabs: TabSnapshot[], openTopics: string[]): TopicQuestion {
  const numbered = numberTabs(tabs);
  const names = openTopics.map((name) => JSON.stringify(name)).join(', ');
  return {
    prompt: [
      'Group related browser tabs. Judge by the subject of the page, not the site it is on. Give each group a short name and the numbers of its tabs. Leave out tabs that do not belong with another tab.',
      ...(names
        ? [
            `These groups already exist: ${names}. If a tab belongs in one, use exactly that name, even for a single tab.`,
          ]
        : []),
      'Reply with JSON only, in this shape: {"groups":[{"name":"string","tabs":[1,2]}]}',
      '',
      ...tabs.map(({ title, url }, index) => `${index + 1}: ${title} (${shortAddress(url)})`),
    ].join('\n'),
    replySchema: topicSchema(tabs.length),
    read(reply) {
      const topics = new Map<TabSnapshot, string>();
      for (const group of readReplyList(reply, 'groups')) {
        if (!isRecord(group) || !isFilledText(group.name) || !Array.isArray(group.tabs)) continue;
        const name = numbered.withoutNumbers(group.name).trim().slice(0, MAX_NAME_LENGTH);
        for (const value of group.tabs) {
          const tab = numbered.find(value);
          if (tab && !topics.has(tab)) topics.set(tab, name);
        }
      }
      return topics;
    },
  };
}

/** The site and path are enough to judge a page by. Params are long and can be private. */
function shortAddress(url: string): string {
  const { hostname, pathname } = new URL(url);
  return hostname.replace(/^www\./, '') + pathname.slice(0, MAX_PATH_LENGTH);
}

// Every list and text has a limit, so a small model can't go on and on.
function topicSchema(tabCount: number): ReplySchema {
  return {
    type: 'object',
    properties: {
      groups: {
        type: 'array',
        maxItems: MAX_TOPICS,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: MAX_NAME_LENGTH },
            tabs: {
              type: 'array',
              maxItems: tabCount,
              items: { type: 'integer', minimum: 1, maximum: tabCount },
            },
          },
          required: ['name', 'tabs'],
          additionalProperties: false,
        },
      },
    },
    required: ['groups'],
    additionalProperties: false,
  };
}
