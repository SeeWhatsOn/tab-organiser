import type { Ai } from '@tab-organiser/ai/ai-function';
import { askTwice, messageOf } from './ask-twice';
import type { GroupSuggestion } from './group-suggestions';
import { keepGroupable } from './groupable-tabs';
import { pageKey } from './same-page';
import type { AiOutcome } from './suggest-tabs';
import { groupByTopic } from './tab-budget';
import type { TabSnapshot } from './tab-snapshot';
import { askForTopics } from './topic-prompt';

/** Keeps each request within what a small model can handle. */
const TABS_PER_REQUEST = 40;

/** Topics found before, by page. Null means no topic fitted, so the page isn't asked about again. */
export type SavedTopics = ReadonlyMap<string, string | null>;

/** What `sortTopics` needs. Without `ai`, only saved topics are used. */
export type SortTopicsInput = {
  tabs: TabSnapshot[];
  saved: SavedTopics;
  ai?: Ai;
};

/** The open tabs by topic. Nothing here has been acted on. */
export type TopicSort = {
  /** All the tabs, with the topics that are known. Pass them to `checkTabs` for the budget. */
  tabs: TabSnapshot[];
  /** A group for each topic with two or more tabs that can be grouped. */
  groups: GroupSuggestion[];
  /** New results to save. Holds what was found before a failure. */
  found: SavedTopics;
  ai: AiOutcome;
};

/**
 * Sorts the open tabs into topics. A tab that has a topic, or whose page is in `saved`, is never
 * sent to the model. Pinned tabs and pages that aren't on the web aren't either.
 */
export async function sortTopics({ tabs, saved, ai }: SortTopicsInput): Promise<TopicSort> {
  const found = new Map<string, string | null>();
  const outcome: AiOutcome = ai ? await findTopics(ai, tabs, saved, found) : { state: 'off' };
  const sorted = applySavedTopics(tabs, new Map([...saved, ...found]));
  const groups = [...groupByTopic(sorted)].map(([name, topicTabs]) => ({
    name,
    tabIds: topicTabs.map(({ id }) => id),
  }));
  return { tabs: sorted, groups: keepGroupable(groups, tabs), found, ai: outcome };
}

/** Asks about the pages without a topic, and adds the answers to `found` as they come in. */
async function findTopics(
  ai: Ai,
  tabs: TabSnapshot[],
  saved: SavedTopics,
  found: Map<string, string | null>,
): Promise<AiOutcome> {
  const unsorted = findUnsorted(tabs, saved);
  try {
    // One at a time, so each request can reuse the topics found by the last.
    for (let start = 0; start < unsorted.length; start += TABS_PER_REQUEST) {
      const part = unsorted.slice(start, start + TABS_PER_REQUEST);
      const openTopics = modelTopics(tabs, new Map([...saved, ...found]));
      for (const [key, topic] of await askAbout(ai, part, openTopics)) found.set(key, topic);
    }
    return { state: 'done' };
  } catch (e: unknown) {
    return { state: 'failed', message: messageOf(e) };
  }
}

/** Gives each tab its saved topic, unless it already has one. Never asks a model. */
export function applySavedTopics<T extends TabSnapshot>(tabs: T[], saved: SavedTopics): T[] {
  return tabs.map((tab) => {
    const topic = tab.topic ?? saved.get(pageKey(tab.url) ?? '');
    return topic ? { ...tab, topic } : tab;
  });
}

/** One tab for each page that has to be sent to the model. */
function findUnsorted(tabs: TabSnapshot[], saved: SavedTopics): TabSnapshot[] {
  const byPage = new Map<string, TabSnapshot>();
  for (const tab of tabs) {
    const key = pageKey(tab.url);
    if (key === undefined || tab.topic || tab.pinned || saved.has(key) || byPage.has(key)) continue;
    byPage.set(key, tab);
  }
  return [...byPage.values()];
}

/** Topics of open tabs that a model named. Names the user typed for a tab group aren't sent. */
function modelTopics(tabs: TabSnapshot[], saved: SavedTopics): string[] {
  return [...new Set(tabs.flatMap(({ url }) => saved.get(pageKey(url) ?? '') ?? []))];
}

async function askAbout(
  ai: Ai,
  tabs: TabSnapshot[],
  openTopics: string[],
): Promise<Map<string, string | null>> {
  const question = askForTopics(tabs, openTopics);
  const topics = await askTwice(ai, question.prompt, question.read, {
    replySchema: question.replySchema,
  });
  const sizes = new Map<string, number>();
  for (const name of topics.values())
    sizes.set(sameName(name), (sizes.get(sameName(name)) ?? 0) + 1);

  return new Map(
    tabs.map((tab) => {
      const name = topics.get(tab);
      if (name === undefined) return [pageKey(tab.url) ?? '', null];
      const openTopic = openTopics.find((each) => sameName(each) === sameName(name));
      // A new topic needs two tabs. With one, the model only repeated the title.
      const isTopic = openTopic !== undefined || (sizes.get(sameName(name)) ?? 0) > 1;
      return [pageKey(tab.url) ?? '', isTopic ? (openTopic ?? name) : null];
    }),
  );
}

function sameName(name: string): string {
  return name.toLowerCase();
}
