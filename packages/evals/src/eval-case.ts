import {
  applySavedTasks,
  describeCards,
  pageKey,
  sortTasks,
  suggestTabs,
  updateCards,
  type GroupSuggestion,
  type SavedTasks,
  type TabSnapshot,
  type TaskCard,
} from '@tab-organiser/suggestions';
import { scoreGroups, type GroupExpectation } from '@tab-organiser/suggestions/evals';
import { compareTexts } from '@tab-organiser/ai/compare-texts';
import type { Ai, Decide } from '@tab-organiser/ai';

// Fixed, so every run gets the same input.
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);

/** A made-up tab list that tests which tabs get grouped. */
export type GroupCase = {
  kind: 'groups';
  name: string;
  tabs: TabSnapshot[];
  expect: GroupExpectation;
};

/** Sorts the tabs of a group case into tasks from scratch, so the two ways can be compared. */
export type TaskCase = Omit<GroupCase, 'kind'> & { kind: 'tasks' };

/** Opens new tabs in a window that is already sorted. */
export type NewTabsCase = Omit<GroupCase, 'kind'> & {
  /** Whether only tier 2 may be used, or the model too. */
  kind: 'new tabs, tier 2 alone' | 'new tabs, tier 2 and AI';
  /** A name for each `together` list. Its last tab is new, and so are the `ungrouped` tabs. */
  taskNames: string[];
};

/** Opens the tabs of a group case one by one, and sorts after each, as when pages pile up. */
export type ArrivingCase = Omit<GroupCase, 'kind'> & { kind: 'tasks, one tab at a time' };

/** Sorts a window that was never sorted, in the two ways that can start with a decision model. */
export type FirstPileCase = Omit<GroupCase, 'kind'> & {
  kind: 'first pile, all to the AI' | 'first pile, from a sample';
};

/** Every kind of case. Add a kind here and in `runCase`. */
export type EvalCase = GroupCase | TaskCase | NewTabsCase | ArrivingCase | FirstPileCase;

/** What a kind of case reports back, whatever it tests. */
export type CaseResult = {
  /** 0 to 1. */
  score: number;
  /** One line on how the score was made up. */
  checks: string;
  /** What the model suggested, one line each. */
  suggested: string[];
  /** What went wrong, one plain-English line each. */
  misses: string[];
};

/** Builds one made-up tab. Number them 1, 2, 3: `chromeTabId` makes the ids `suggestTabs` gets. */
export function tab(
  id: number,
  title: string,
  url: string,
  state: { pinned?: boolean; audible?: boolean } = {},
): TabSnapshot {
  return {
    id,
    url,
    title,
    lastAccessed: NOW,
    pinned: false,
    audible: false,
    windowId: 1,
    isGrouped: false,
    ...state,
  };
}

/**
 * Runs one case against a model. With `decide`, tasks are sorted as the app does with a decision
 * model too, and `withCards` lets that model read task cards. Throws if a model gives no usable answer.
 */
export function runCase(
  evalCase: EvalCase,
  ai: Ai,
  decide?: Decide,
  withCards = false,
): Promise<CaseResult> {
  switch (evalCase.kind) {
    case 'groups':
      return runGroupCase(evalCase, ai);
    case 'tasks':
      return runTaskCase(evalCase, ai, decide);
    case 'first pile, all to the AI':
      return runTaskCase(evalCase, ai, decide);
    case 'first pile, from a sample':
      return runTaskCase(evalCase, ai, decide, true);
    case 'tasks, one tab at a time':
      return runArrivingCase(evalCase, ai, decide, withCards);
    case 'new tabs, tier 2 alone':
      return runNewTabsCase(evalCase);
    case 'new tabs, tier 2 and AI':
      return runNewTabsCase(evalCase, ai, decide, withCards);
  }
}

// Calls `suggestTabs`, as the popup does, so the score covers the real prompt, parsing and retry.
// Asks only for groups, so a problem with another kind of suggestion can't fail this case.
async function runGroupCase({ name, tabs, expect }: GroupCase, ai: Ai): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  const { groups: chromeGroups, ai: outcome } = await suggestTabs({
    tabs: tabs.map((each) => ({ ...each, id: chromeTabId(each.id) })),
    now: NOW,
    ai,
    aiKinds: ['groups'],
  });
  if (outcome.state === 'failed') throw new Error(outcome.message);
  // Back to the case's own numbers, so results are easy to check against the case file.
  const caseNumbers = new Map(tabs.map(({ id }) => [chromeTabId(id), id]));
  const groups = chromeGroups.map((group) => ({
    ...group,
    tabIds: group.tabIds.flatMap((id) => caseNumbers.get(id) ?? []),
  }));
  return scoreResult(groups, expect, tabs);
}

// The prompt numbers the tabs itself, so their ids never reach the model.
async function runTaskCase(
  { name, tabs, expect }: TaskCase | FirstPileCase,
  ai: Ai,
  decide?: Decide,
  startWithSample = false,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  const sort = { tabs, saved: new Map(), compareTexts, ai, decide, startWithSample };
  const { groups, ai: outcome } = await sortTasks(sort);
  if (outcome.state === 'failed') throw new Error(outcome.message);
  return scoreResult(groups, expect, tabs);
}

/** Keeps what is found between sorts, as the app does. Only the groups at the end are scored. */
async function runArrivingCase(
  { name, tabs, expect }: ArrivingCase,
  ai: Ai,
  decide?: Decide,
  withCards = false,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  let saved: SavedTasks = new Map();
  let cards: TaskCard[] = [];
  let groups: GroupSuggestion[] = [];
  for (const [index] of tabs.entries()) {
    const open = tabs.slice(0, index + 1);
    const sorted = await sortTasks({ tabs: open, saved, cards, compareTexts, ai, decide });
    if (sorted.ai.state === 'failed') throw new Error(sorted.ai.message);
    saved = new Map([...saved, ...sorted.found]);
    groups = sorted.groups;
    if (withCards) cards = await makeCards(ai, sorted.tabs, saved, cards);
  }
  return scoreResult(groups, expect, tabs);
}

/** Scores the share of new tabs that got the right task, or rightly got none. */
async function runNewTabsCase(
  { name, tabs, expect, taskNames }: NewTabsCase,
  ai?: Ai,
  decide?: Decide,
  withCards = false,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  const { together = [], ungrouped = [] } = expect;
  const expected = new Map<number, string | undefined>(ungrouped.map((id) => [id, undefined]));
  const saved = new Map<string, string>();
  for (const [index, ids] of together.entries()) {
    expected.set(ids.at(-1) ?? 0, taskNames[index]);
    for (const { id, url } of tabs) {
      if (ids.slice(0, -1).includes(id)) saved.set(pageKey(url) ?? '', taskNames[index] ?? '');
    }
  }
  const open = tabs.filter(({ id, url }) => expected.has(id) || saved.has(pageKey(url) ?? ''));
  const cards = withCards && ai ? await makeCards(ai, applySavedTasks(open, saved), saved) : [];
  const sort = { tabs: open, saved, cards, compareTexts, ai, decide };
  const { tabs: sorted, ai: outcome } = await sortTasks(sort);
  if (outcome.state === 'failed') throw new Error(outcome.message);

  const newTabs = sorted.filter(({ id }) => expected.has(id));
  const wrong = newTabs.filter(({ id, task }) => task !== expected.get(id));
  const right = newTabs.length - wrong.length;
  return {
    score: right / newTabs.length,
    checks: `${right} of ${newTabs.length} new tabs`,
    suggested: newTabs.flatMap(({ title, task }) => (task ? [`${task}: "${title}"`] : [])),
    misses: wrong.map(
      ({ id, title }) => `"${title}" should be in ${expected.get(id) ?? 'no open task'}`,
    ),
  };
}

/** Makes the cards as the app does, so they hold nothing the app wouldn't know. */
async function makeCards(
  ai: Ai,
  tabs: TabSnapshot[],
  saved: SavedTasks,
  before: TaskCard[] = [],
): Promise<TaskCard[]> {
  const modelNames = [...saved.values()].filter((task) => typeof task === 'string');
  const cards = updateCards({
    cards: before,
    tabs,
    modelNames,
    now: NOW,
    newId: () => crypto.randomUUID(),
  });
  const answers = new Map((await describeCards({ cards, ai })).map((each) => [each.id, each]));
  return cards.map((card) => ({ ...card, ...answers.get(card.id) }));
}

function scoreResult(
  groups: GroupSuggestion[],
  expect: GroupExpectation,
  tabs: TabSnapshot[],
): CaseResult {
  const { score, joined, separate, misses } = scoreGroups(groups, expect, tabs);
  return {
    score,
    checks: `together ${joined.passed}/${joined.total}, kept apart ${separate.passed}/${separate.total}`,
    suggested: groups.map((group) => `${group.name}: tabs ${group.tabIds.join(', ')}`),
    misses,
  };
}

/**
 * Turns a case's tab number into an id like Chrome's: long, mostly the same digits as its
 * neighbours', and not in tab order. A prompt that showed these would score worse on Gemini Nano.
 * Never repeats below 1009.
 */
function chromeTabId(caseNumber: number): number {
  return 1_283_746_000 + ((caseNumber * 397) % 1009);
}

/** Catches typing mistakes in a case, which would otherwise look like the model's mistakes. */
function checkCase(name: string, tabs: TabSnapshot[], expect: GroupExpectation): void {
  const known = new Set(tabs.map(({ id }) => id));
  if (known.size !== tabs.length) throw new Error(`Case "${name}" uses a tab id twice.`);
  const { together = [], apart = [], ungrouped = [] } = expect;
  // Without both sides, one big group or no groups at all could get full marks.
  if (together.length === 0 || apart.length + ungrouped.length === 0) {
    throw new Error(`Case "${name}" needs \`together\`, and \`apart\` or \`ungrouped\`.`);
  }
  const unknown = [...together, ...apart, ungrouped].flat().filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new Error(`Case "${name}" expects tabs it doesn't have: ${unknown.join(', ')}.`);
  }
}
