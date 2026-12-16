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

/** Builds the request. `openTopics` are the topics other open tabs already have. */
export function askForTopics(tabs: TabSnapshot[], openTopics: string[]): TopicQuestion {
  const numbered = numberTabs(tabs.map((tab) => ({ ...tab, url: shortAddress(tab.url) })));
  const byId = new Map(tabs.map((tab) => [tab.id, tab]));
  return {
    prompt: [
      'Group related browser tabs by topic. Reply with JSON only.',
      'Shape: {"topics":[{"name":"string","tabs":[1,2]}]}',
      'Judge by the subject of the page, not the site it is on.',
      'Give each topic a short name and the ids of its tabs.',
      ...(openTopics.length > 0
        ? [
            `If a tab fits one of these topics, use that name: ${openTopics.map((name) => JSON.stringify(name)).join(', ')}`,
            'Leave out tabs that fit none of them and do not belong with another tab.',
          ]
        : ['Leave out tabs that do not belong with another tab.']),
      '',
      numbered.table,
    ].join('\n'),
    replySchema: topicSchema(tabs.length),
    read(reply) {
      const topics = new Map<TabSnapshot, string>();
      for (const topic of readReplyList(reply, 'topics')) {
        if (!isRecord(topic) || !isFilledText(topic.name) || !Array.isArray(topic.tabs)) continue;
        const name = numbered.withoutNumbers(topic.name).trim().slice(0, MAX_NAME_LENGTH);
        for (const value of topic.tabs) {
          const tab = byId.get(numbered.find(value)?.id ?? -1);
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
      topics: {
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
    required: ['topics'],
    additionalProperties: false,
  };
}
