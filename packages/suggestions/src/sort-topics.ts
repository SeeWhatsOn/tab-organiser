import type { Ai } from '@tab-organiser/ai/ai-function';
import type { CompareTexts } from '@tab-organiser/ai/compare-texts';
import type { Decide } from '@tab-organiser/ai/decide';
import { askTwice, messageOf } from './ask-twice';
import { decideTopics } from './decide-topics';
import type { GroupSuggestion } from './group-suggestions';
import { keepGroupable } from './groupable-tabs';
import { createSiteMatcher } from './protected-sites';
import { pageKey } from './same-page';
import type { AiOutcome } from './suggest-tabs';
import { groupByTopic } from './tab-budget';
import type { TabSnapshot } from './tab-snapshot';
import { askForTopics } from './topic-prompt';

/** Keeps each request within what a small model can handle. */
const TABS_PER_REQUEST = 40;

/**
 * How alike a tab has to be, on average, to the tabs of an open topic to join it without asking the
 * model. Strict on purpose: at 0.1 the word comparison settled 10 of 55 made-up tabs, none wrongly.
 */
const CLEAR_MATCH = 0.1;

/**
 * How often a page that fits no topic is sent in all. More than once, because related pages often
 * arrive one at a time.
 */
const MAX_TIMES_SENT = 5;

/** Why tabs are in one topic. Words and models both judge by titles and addresses only. */
const TOPIC_REASON = 'Their titles and addresses suggest the same topic.';

/** A page that fitted no topic, and how many times the model was asked about it. */
export type NoTopic = { timesSent: number };

/** The topic found for each page before, or that none fitted. */
export type SavedTopics = ReadonlyMap<string, string | NoTopic>;

/** What `sortTopics` needs. Without `ai`, only saved topics and clear matches are used. */
export type SortTopicsInput = {
  tabs: TabSnapshot[];
  saved: SavedTopics;
  /** Finds clear matches with open topics, so fewer tabs go to the model. */
  compareTexts?: CompareTexts;
  ai?: Ai;
  /**
   * Puts each new page in a task it clearly fits, such as Clef Flash in Ollama. Pages it is unsure
   * about go to `ai`. If it fails, nothing is sent to `ai` either.
   */
  decide?: Decide;
  /** Sites whose pages must not reach the model. They can still match an open topic by words. */
  unsentSites?: string[];
  /** Given the results of each request before the next is sent. If it fails, sorting stops. */
  onFound?: (part: SavedTopics) => Promise<void>;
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
 * Sorts the open tabs into topics. A tab that has a topic, or whose page has one in `saved`, is
 * never sent to the model. A page that fitted none is sent again a few times at most, and only in
 * the space left in a request for new pages. Pinned tabs, incognito tabs and pages that aren't on the web aren't either.
 */
export async function sortTopics({
  tabs: allTabs,
  saved,
  compareTexts,
  ai,
  decide,
  unsentSites = [],
  onFound,
}: SortTopicsInput): Promise<TopicSort> {
  const tabs = allTabs.filter(({ incognito }) => !incognito);
  const matches = compareTexts
    ? await matchOpenTopics(compareTexts, tabs, saved)
    : new Map<string, string>();
  // The user can close a group they named, so a match with one is worked out again each time.
  const named = modelTopics(tabs, saved);
  const isUnsent = createSiteMatcher(unsentSites);
  const sendable = tabs.filter(({ url }) => !isUnsent(url));
  const found = new Map<string, string | NoTopic>(
    [...matches].filter(([, name]) => named.includes(name)),
  );
  const known = new Map<string, string | NoTopic>([...saved, ...matches]);
  // Only names a model gave, and only those of pages that may be sent. A user's group names stay here.
  const tasks = modelTopics(sendable, saved);
  let outcome: AiOutcome = { state: 'off' };
  if (decide) {
    try {
      const decided = await decideTopics(decide, neverSent(sendable, known), tasks);
      const part = new Map([...decided].map(([tab, name]) => [pageKey(tab.url) ?? '', name]));
      for (const [key, name] of part) {
        found.set(key, name);
        known.set(key, name);
      }
      if (part.size > 0) await onFound?.(part);
      outcome = { state: 'done' };
    } catch (e: unknown) {
      outcome = { state: 'failed', message: messageOf(e) };
    }
  }
  if (ai && outcome.state !== 'failed') {
    outcome = await findTopics(ai, sendable, known, tasks, found, onFound);
  }
  const topics: SavedTopics = new Map([...known, ...found]);
  const sorted = applySavedTopics(tabs, topics);
  const groups = [...groupByTopic(sorted)].map(([name, topicTabs]) => ({
    name,
    tabIds: topicTabs.map(({ id }) => id),
    reason: TOPIC_REASON,
  }));
  return {
    tabs: applySavedTopics(allTabs, topics),
    groups: keepGroupable(groups, tabs),
    found,
    ai: outcome,
  };
}

/** Gives a page without a topic the open topic it clearly matches, if there is one. */
async function matchOpenTopics(
  compareTexts: CompareTexts,
  tabs: TabSnapshot[],
  saved: SavedTopics,
): Promise<Map<string, string>> {
  const matches = new Map<string, string>();
  const unsorted = findWithoutTopic(tabs, saved);
  const topics = [...groupByTopic(applySavedTopics(tabs, saved))];
  if (unsorted.length === 0 || topics.length === 0) return matches;

  const compared = [...unsorted, ...topics.flatMap(([, topicTabs]) => topicTabs)];
  const alikeness = await compareTexts(compared.map(describeTab));
  for (const [row, tab] of unsorted.entries()) {
    let best = { name: '', score: 0 };
    let column = unsorted.length;
    for (const [name, topicTabs] of topics) {
      const scores = alikeness[row]?.slice(column, column + topicTabs.length) ?? [];
      const score = scores.reduce((sum, each) => sum + each, 0) / topicTabs.length;
      if (score > best.score) best = { name, score };
      column += topicTabs.length;
    }
    const key = pageKey(tab.url);
    if (key !== undefined && best.score >= CLEAR_MATCH) matches.set(key, best.name);
  }
  return matches;
}

/** The title and path. The site is left out, because one site can have pages on any subject. */
function describeTab({ title, url }: TabSnapshot): string {
  return `${title} ${URL.canParse(url) ? new URL(url).pathname : ''}`;
}

/** Asks about the pages without a topic, and adds the answers to `found` as they come in. */
async function findTopics(
  ai: Ai,
  tabs: TabSnapshot[],
  known: SavedTopics,
  /** Names the model gave to open topics. Names the user typed aren't sent. */
  named: string[],
  found: Map<string, string | NoTopic>,
  onFound: SortTopicsInput['onFound'],
): Promise<AiOutcome> {
  const savedFor = ({ url }: TabSnapshot) => known.get(pageKey(url) ?? '');
  const withoutTopic = findWithoutTopic(tabs, known);
  const newPages = withoutTopic.filter((tab) => savedFor(tab) === undefined);
  // Those sent least go first, if there isn't space for all.
  const leftOver = withoutTopic
    .map((tab) => ({ tab, timesSent: timesSent(savedFor(tab)) }))
    .filter((each) => each.timesSent > 0 && each.timesSent < MAX_TIMES_SENT)
    .toSorted((a, b) => a.timesSent - b.timesSent)
    .map(({ tab }) => tab);
  const openTopics = new Set(named);
  try {
    // One at a time, so each request can reuse the topics found by the last.
    for (let start = 0; start < newPages.length; start += TABS_PER_REQUEST) {
      const part = newPages.slice(start, start + TABS_PER_REQUEST);
      part.push(...leftOver.splice(0, TABS_PER_REQUEST - part.length));
      // A page alone can't start a topic, so it waits until there is something to compare it with.
      if (part.length === 1 && openTopics.size === 0) break;
      const partFound = new Map<string, string | NoTopic>();
      for (const [tab, topic] of await askAbout(ai, part, [...openTopics])) {
        partFound.set(pageKey(tab.url) ?? '', topic ?? { timesSent: timesSent(savedFor(tab)) + 1 });
        if (topic !== undefined) openTopics.add(topic);
      }
      for (const [key, topic] of partFound) found.set(key, topic);
      await onFound?.(partFound);
    }
    return { state: 'done' };
  } catch (e: unknown) {
    return { state: 'failed', message: messageOf(e) };
  }
}

function timesSent(saved: string | NoTopic | undefined): number {
  return typeof saved === 'object' ? saved.timesSent : 0;
}

/** Gives each tab its saved topic, unless it already has one. Never asks a model. */
export function applySavedTopics<T extends TabSnapshot>(tabs: T[], saved: SavedTopics): T[] {
  return tabs.map((tab) => {
    const topic = tab.topic ?? saved.get(pageKey(tab.url) ?? '');
    return typeof topic === 'string' ? { ...tab, topic } : tab;
  });
}

/** One tab for each page that was never sent: it has no topic and wasn't found to fit none. */
function neverSent(tabs: TabSnapshot[], known: SavedTopics): TabSnapshot[] {
  return findWithoutTopic(tabs, known).filter(({ url }) => !known.has(pageKey(url) ?? ''));
}

/** One tab for each page that has no topic yet. */
function findWithoutTopic(tabs: TabSnapshot[], saved: SavedTopics): TabSnapshot[] {
  const byPage = new Map<string, TabSnapshot>();
  for (const tab of tabs) {
    const key = pageKey(tab.url);
    if (key === undefined || tab.topic || tab.pinned || byPage.has(key)) continue;
    if (typeof saved.get(key) === 'string') continue;
    byPage.set(key, tab);
  }
  return [...byPage.values()];
}

/** The topics of open tabs that a model named. */
function modelTopics(tabs: TabSnapshot[], saved: SavedTopics): string[] {
  const topics = tabs.map(({ url }) => saved.get(pageKey(url) ?? ''));
  return [...new Set(topics.filter((topic) => typeof topic === 'string'))];
}

/** Asks about these tabs. A tab that fits no topic gets `undefined`. */
async function askAbout(
  ai: Ai,
  tabs: TabSnapshot[],
  openTopics: string[],
): Promise<Map<TabSnapshot, string | undefined>> {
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
      if (name === undefined) return [tab, undefined];
      const openTopic = openTopics.find((each) => sameName(each) === sameName(name));
      // A new topic needs two tabs. With one, the model only repeated the title.
      const isTopic = openTopic !== undefined || (sizes.get(sameName(name)) ?? 0) > 1;
      return [tab, isTopic ? (openTopic ?? name) : undefined];
    }),
  );
}

function sameName(name: string): string {
  return name.toLowerCase();
}
