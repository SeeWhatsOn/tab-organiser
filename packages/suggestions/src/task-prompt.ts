import type { ReplySchema } from '@tab-organiser/ai/ai-function';
import { isFilledText, isRecord, readReplyList } from './model-reply';
import { numberTabs } from './numbered-tabs';
import { shortAddress } from './short-address';
import type { TabSnapshot } from './tab-snapshot';

const MAX_TASKS = 10;
const MAX_NAME_LENGTH = 40;

/** One request to sort tabs into tasks, and how to read its reply. */
export type TaskQuestion = {
  prompt: string;
  replySchema: ReplySchema;
  /** Reads each tab's task. Tabs the model left out aren't in it. Throws if it can't be read. */
  read(reply: string): Map<TabSnapshot, string>;
};

/**
 * Builds the request. `openTasks` are the tasks other open tabs already have. Tested on Gemini
 * Nano: one line per tab worked better than a table, above all for pages that share a site.
 * With `isSample`, it says that more tabs follow, so the groups aren't too broad to file them in.
 */
export function askForTasks(
  tabs: TabSnapshot[],
  openTasks: string[],
  isSample = false,
): TaskQuestion {
  const numbered = numberTabs(tabs);
  const names = openTasks.map((name) => JSON.stringify(name)).join(', ');
  return {
    prompt: [
      'Group related browser tabs. Judge by the subject of the page, not the site it is on. Give each group a short name and the numbers of its tabs. Leave out tabs that do not belong with another tab.',
      ...(isSample
        ? [
            'These are only some of the tabs. The rest are added to your groups later, so make each group one specific task, not a broad subject.',
          ]
        : []),
      ...(names
        ? [
            `These groups already exist: ${names}. If a tab belongs in one, use exactly that name, even for a single tab.`,
          ]
        : []),
      'Reply with JSON only, in this shape: {"groups":[{"name":"string","tabs":[1,2]}]}',
      '',
      ...tabs.map(({ title, url }, index) => `${index + 1}: ${title} (${shortAddress(url)})`),
    ].join('\n'),
    replySchema: taskSchema(tabs.length),
    read(reply) {
      const tasks = new Map<TabSnapshot, string>();
      for (const group of readReplyList(reply, 'groups')) {
        if (!isRecord(group) || !isFilledText(group.name) || !Array.isArray(group.tabs)) continue;
        const name = numbered.withoutNumbers(group.name).trim().slice(0, MAX_NAME_LENGTH);
        for (const value of group.tabs) {
          const tab = numbered.find(value);
          if (tab && !tasks.has(tab)) tasks.set(tab, name);
        }
      }
      return tasks;
    },
  };
}

// Every list and text has a limit, so a small model can't go on and on.
function taskSchema(tabCount: number): ReplySchema {
  return {
    type: 'object',
    properties: {
      groups: {
        type: 'array',
        maxItems: MAX_TASKS,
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
