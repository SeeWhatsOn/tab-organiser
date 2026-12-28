import type { Ai } from '@tab-organiser/ai/ai-function';
import type { CompareTexts } from '@tab-organiser/ai/compare-texts';
import type { Decide } from '@tab-organiser/ai/decide';
import { askTwice, messageOf } from './ask-twice';
import { decideTasks } from './decide-tasks';
import type { GroupSuggestion } from './group-suggestions';
import { isSameTask, keepGroupable } from './groupable-tabs';
import { createSiteMatcher } from './protected-sites';
import { pageKey } from './same-page';
import { describeNewTasks, pickSample, SAMPLE_SIZE } from './start-from-sample';
import type { AiOutcome } from './suggest-tabs';
import { groupByTask } from './tab-budget';
import type { TabSnapshot } from './tab-snapshot';
import { withAnswers, type TaskAnswer } from './task-answers';
import { describeCard, keptFromTextModel, tasksToOffer, type TaskCard } from './task-cards';
import { askForTasks } from './task-prompt';

/** Keeps each request within what a small model can handle. */
const TABS_PER_REQUEST = 40;

/**
 * How alike a tab has to be, on average, to the tabs of an open task to join it without asking the
 * model. Strict on purpose: at 0.1 the word comparison settled 10 of 55 made-up tabs, none wrongly.
 */
const CLEAR_MATCH = 0.1;

/**
 * How often a page that fits no task is sent in all. More than once, because related pages often
 * arrive one at a time.
 */
const MAX_TIMES_SENT = 5;

/** Why tabs are in one task. Words and models both judge by titles and addresses only. */
const TASK_REASON = 'Their titles and addresses suggest the same task.';

/**
 * A page that fitted no task, and how many times the model was asked about it. `isAnswer` means the
 * user said so, so nothing may give it a task.
 */
export type NoTask = { timesSent: number; isAnswer?: true };

/** The task found for each page before, or that none fitted. */
export type SavedTasks = ReadonlyMap<string, string | NoTask>;

/** What `sortTasks` needs. Without `ai`, only saved tasks and clear matches are used. */
export type SortTasksInput = {
  tabs: TabSnapshot[];
  saved: SavedTasks;
  /** The saved tasks, open or not. Only `decide` reads them. */
  cards?: readonly TaskCard[];
  /** What the user said about pages. Goes before everything else, and never to `ai`. */
  answers?: readonly TaskAnswer[];
  /** Finds clear matches with open tasks, so fewer tabs go to the model. */
  compareTexts?: CompareTexts;
  ai?: Ai;
  /**
   * Puts each new page in a task it clearly fits, such as Clef Flash in Ollama. Pages it is unsure
   * about go to `ai`. If it fails, nothing more is sent to `ai` either.
   */
  decide?: Decide;
  /**
   * With `decide` and no tasks yet, lets `ai` name the first tasks from a sample of the tabs, so
   * `decide` can file the rest. Without it, `ai` sorts them all.
   */
  startWithSample?: boolean;
  /** Sites whose pages must not reach the model. They can still match an open task by words. */
  unsentSites?: string[];
  /** Given the results of each request before the next is sent. If it fails, sorting stops. */
  onFound?: (part: SavedTasks) => Promise<void>;
};

/** The open tabs by task. Nothing here has been acted on. */
export type TaskSort = {
  /** All the tabs, with the tasks that are known. Pass them to `checkTabs` for the budget. */
  tabs: TabSnapshot[];
  /** A group for each task with two or more tabs that can be grouped. */
  groups: GroupSuggestion[];
  /** New results to save. Holds what was found before a failure. */
  found: SavedTasks;
  /** What each new task covers, for its card. Only for tasks named from a sample. */
  covers: ReadonlyMap<string, string>;
  ai: AiOutcome;
};

/**
 * Sorts the open tabs into tasks. A tab that has a task, or whose page has one in `saved`, is
 * never sent to the model. A page that fitted none is sent again a few times at most, and only in
 * the space left in a request for new pages. Pinned tabs, incognito tabs and pages that aren't on the web aren't either.
 */
export async function sortTasks({
  tabs: allTabs,
  saved: savedBefore,
  cards = [],
  answers = [],
  compareTexts,
  ai,
  decide,
  startWithSample = false,
  unsentSites = [],
  onFound,
}: SortTasksInput): Promise<TaskSort> {
  const tabs = allTabs.filter(({ incognito }) => !incognito);
  const saved = withAnswers(savedBefore, answers);
  const matches = compareTexts
    ? await matchOpenTasks(compareTexts, tabs, saved)
    : new Map<string, string>();
  // The user can close a group they named, so a match with one is worked out again each time.
  const named = tasksOf(tabs, savedBefore);
  const isUnsent = createSiteMatcher(unsentSites);
  const sendable = tabs.filter(({ url }) => !isUnsent(url));
  const found = new Map<string, string | NoTask>(
    [...matches].filter(([, name]) => named.includes(name)),
  );
  // Matches are only for pages without a task, so they never replace an answer.
  const known = new Map<string, string | NoTask>([...saved, ...matches]);
  // The text model gets only names a model gave, of pages that may be sent. Never the user's own.
  const isKept = keptFromTextModel(cards, unsentSites);
  const openTasks = tasksOf(sendable, saved);
  const isFromModel = (name: string) =>
    named.includes(name) ||
    cards.some((card) => card.namedBy === 'model' && isSameTask(card.name, name));
  const offered = openTasks.filter((name) => isFromModel(name) && !isKept(name));
  let covers: ReadonlyMap<string, string> = new Map();
  let outcome: AiOutcome = { state: 'off' };
  if (decide) {
    try {
      let choices = tasksToOffer(openTasks, cards, unsentSites, answers);
      const newPages = neverSent(sendable, known);
      // Nothing for the decision model to pick from yet, so the text model has to start.
      if (startWithSample && ai && choices.length === 0 && newPages.length > SAMPLE_SIZE) {
        const sample = pickSample(newPages);
        const part = new Map<string, string | NoTask>();
        for (const [tab, task] of await askAbout(ai, sample, [], true)) {
          part.set(pageKey(tab.url) ?? '', task ?? { timesSent: 1 });
        }
        for (const [key, task] of part) {
          found.set(key, task);
          known.set(key, task);
        }
        await onFound?.(part);
        const sorted = applySavedTasks(sample, part);
        covers = await describeNewTasks(ai, sorted);
        // Not added to `offered`: given these names, a model named hardly any tasks for the rest.
        choices = [...groupByTask(sorted).keys()].map((name) => ({
          name,
          description: describeCard({ name, covers: covers.get(name) ?? '' }),
        }));
      }
      const decided = await decideTasks(decide, neverSent(sendable, known), choices);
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
    outcome = await findTasks(ai, sendable, known, offered, found, onFound);
  }
  const tasks: SavedTasks = new Map([...known, ...found]);
  const sorted = applySavedTasks(tabs, tasks);
  const groups = [...groupByTask(sorted)].map(([name, taskTabs]) => ({
    name,
    tabIds: taskTabs.map(({ id }) => id),
    reason: TASK_REASON,
  }));
  return {
    tabs: applySavedTasks(allTabs, tasks),
    groups: keepGroupable(groups, tabs),
    found,
    covers,
    ai: outcome,
  };
}

/** Gives a page without a task the open task it clearly matches, if there is one. */
async function matchOpenTasks(
  compareTexts: CompareTexts,
  tabs: TabSnapshot[],
  saved: SavedTasks,
): Promise<Map<string, string>> {
  const matches = new Map<string, string>();
  const unsorted = findWithoutTask(tabs, saved);
  const tasks = [...groupByTask(applySavedTasks(tabs, saved))];
  if (unsorted.length === 0 || tasks.length === 0) return matches;

  const compared = [...unsorted, ...tasks.flatMap(([, taskTabs]) => taskTabs)];
  const alikeness = await compareTexts(compared.map(describeTab));
  for (const [row, tab] of unsorted.entries()) {
    let best = { name: '', score: 0 };
    let column = unsorted.length;
    for (const [name, taskTabs] of tasks) {
      const scores = alikeness[row]?.slice(column, column + taskTabs.length) ?? [];
      const score = scores.reduce((sum, each) => sum + each, 0) / taskTabs.length;
      if (score > best.score) best = { name, score };
      column += taskTabs.length;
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

/** Asks about the pages without a task, and adds the answers to `found` as they come in. */
async function findTasks(
  ai: Ai,
  tabs: TabSnapshot[],
  known: SavedTasks,
  /** Names the model gave to open tasks. Names the user typed aren't sent. */
  named: string[],
  found: Map<string, string | NoTask>,
  onFound: SortTasksInput['onFound'],
): Promise<AiOutcome> {
  const savedFor = ({ url }: TabSnapshot) => known.get(pageKey(url) ?? '');
  const withoutTask = findWithoutTask(tabs, known);
  const newPages = withoutTask.filter((tab) => savedFor(tab) === undefined);
  // Those sent least go first, if there isn't space for all.
  const leftOver = withoutTask
    .map((tab) => ({ tab, timesSent: timesSent(savedFor(tab)) }))
    .filter((each) => each.timesSent > 0 && each.timesSent < MAX_TIMES_SENT)
    .toSorted((a, b) => a.timesSent - b.timesSent)
    .map(({ tab }) => tab);
  const openTasks = new Set(named);
  try {
    // One at a time, so each request can reuse the tasks found by the last.
    for (let start = 0; start < newPages.length; start += TABS_PER_REQUEST) {
      const part = newPages.slice(start, start + TABS_PER_REQUEST);
      part.push(...leftOver.splice(0, TABS_PER_REQUEST - part.length));
      // A page alone can't start a task, so it waits until there is something to compare it with.
      if (part.length === 1 && openTasks.size === 0) break;
      const partFound = new Map<string, string | NoTask>();
      for (const [tab, task] of await askAbout(ai, part, [...openTasks])) {
        partFound.set(pageKey(tab.url) ?? '', task ?? { timesSent: timesSent(savedFor(tab)) + 1 });
        if (task !== undefined) openTasks.add(task);
      }
      for (const [key, task] of partFound) found.set(key, task);
      await onFound?.(partFound);
    }
    return { state: 'done' };
  } catch (e: unknown) {
    return { state: 'failed', message: messageOf(e) };
  }
}

function timesSent(saved: string | NoTask | undefined): number {
  return typeof saved === 'object' ? saved.timesSent : 0;
}

/** Gives each tab its saved task, unless it already has one. Never asks a model. */
export function applySavedTasks<T extends TabSnapshot>(tabs: T[], saved: SavedTasks): T[] {
  return tabs.map((tab) => {
    const task = tab.task ?? saved.get(pageKey(tab.url) ?? '');
    return typeof task === 'string' ? { ...tab, task } : tab;
  });
}

/** One tab for each page that was never sent: it has no task and wasn't found to fit none. */
function neverSent(tabs: TabSnapshot[], known: SavedTasks): TabSnapshot[] {
  return findWithoutTask(tabs, known).filter(({ url }) => !known.has(pageKey(url) ?? ''));
}

/** One tab for each page that has no task yet. */
function findWithoutTask(tabs: TabSnapshot[], saved: SavedTasks): TabSnapshot[] {
  const byPage = new Map<string, TabSnapshot>();
  for (const tab of tabs) {
    const key = pageKey(tab.url);
    if (key === undefined || tab.task || tab.pinned || byPage.has(key)) continue;
    const known = saved.get(key);
    if (typeof known === 'string' || known?.isAnswer) continue;
    byPage.set(key, tab);
  }
  return [...byPage.values()];
}

/** The saved tasks of open tabs. */
function tasksOf(tabs: TabSnapshot[], saved: SavedTasks): string[] {
  const tasks = tabs.map(({ url }) => saved.get(pageKey(url) ?? ''));
  return [...new Set(tasks.filter((task) => typeof task === 'string'))];
}

/** Asks about these tabs. A tab that fits no task gets `undefined`. */
async function askAbout(
  ai: Ai,
  tabs: TabSnapshot[],
  openTasks: string[],
  isSample = false,
): Promise<Map<TabSnapshot, string | undefined>> {
  const question = askForTasks(tabs, openTasks, isSample);
  const tasks = await askTwice(ai, question.prompt, question.read, {
    replySchema: question.replySchema,
  });
  const sizes = new Map<string, number>();
  for (const name of tasks.values())
    sizes.set(sameName(name), (sizes.get(sameName(name)) ?? 0) + 1);

  return new Map(
    tabs.map((tab) => {
      const name = tasks.get(tab);
      if (name === undefined) return [tab, undefined];
      const openTask = openTasks.find((each) => sameName(each) === sameName(name));
      // A new task needs two tabs. With one, the model only repeated the title.
      const isTask = openTask !== undefined || (sizes.get(sameName(name)) ?? 0) > 1;
      return [tab, isTask ? (openTask ?? name) : undefined];
    }),
  );
}

function sameName(name: string): string {
  return name.toLowerCase();
}
