import {
  pageKey,
  sortTopics,
  suggestTabs,
  type GroupSuggestion,
  type SavedTopics,
  type TabSnapshot,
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

/** Sorts the tabs of a group case into topics from scratch, so the two ways can be compared. */
export type TopicCase = Omit<GroupCase, 'kind'> & { kind: 'topics' };

/** Opens new tabs in a window that is already sorted. */
export type NewTabsCase = Omit<GroupCase, 'kind'> & {
  /** Whether only tier 2 may be used, or the model too. */
  kind: 'new tabs, tier 2 alone' | 'new tabs, tier 2 and AI';
  /** A name for each `together` list. Its last tab is new, and so are the `ungrouped` tabs. */
  topicNames: string[];
};

/** Opens the tabs of a group case one by one, and sorts after each, as when pages pile up. */
export type ArrivingCase = Omit<GroupCase, 'kind'> & { kind: 'topics, one tab at a time' };

/** Every kind of case. Add a kind here and in `runCase`. */
export type EvalCase = GroupCase | TopicCase | NewTabsCase | ArrivingCase;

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
 * Runs one case against a model. With `decide`, topics are sorted as the app does with a decision
 * model too. Throws if a model gives no usable answer.
 */
export function runCase(evalCase: EvalCase, ai: Ai, decide?: Decide): Promise<CaseResult> {
  switch (evalCase.kind) {
    case 'groups':
      return runGroupCase(evalCase, ai);
    case 'topics':
      return runTopicCase(evalCase, ai, decide);
    case 'topics, one tab at a time':
      return runArrivingCase(evalCase, ai, decide);
    case 'new tabs, tier 2 alone':
      return runNewTabsCase(evalCase);
    case 'new tabs, tier 2 and AI':
      return runNewTabsCase(evalCase, ai, decide);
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
async function runTopicCase(
  { name, tabs, expect }: TopicCase,
  ai: Ai,
  decide?: Decide,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  const sort = { tabs, saved: new Map(), compareTexts, ai, decide };
  const { groups, ai: outcome } = await sortTopics(sort);
  if (outcome.state === 'failed') throw new Error(outcome.message);
  return scoreResult(groups, expect, tabs);
}

/** Keeps what is found between sorts, as the app does. Only the groups at the end are scored. */
async function runArrivingCase(
  { name, tabs, expect }: ArrivingCase,
  ai: Ai,
  decide?: Decide,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  let saved: SavedTopics = new Map();
  let groups: GroupSuggestion[] = [];
  for (const [index] of tabs.entries()) {
    const open = tabs.slice(0, index + 1);
    const sorted = await sortTopics({ tabs: open, saved, compareTexts, ai, decide });
    if (sorted.ai.state === 'failed') throw new Error(sorted.ai.message);
    saved = new Map([...saved, ...sorted.found]);
    groups = sorted.groups;
  }
  return scoreResult(groups, expect, tabs);
}

/** Scores the share of new tabs that got the right topic, or rightly got none. */
async function runNewTabsCase(
  { name, tabs, expect, topicNames }: NewTabsCase,
  ai?: Ai,
  decide?: Decide,
): Promise<CaseResult> {
  checkCase(name, tabs, expect);
  const { together = [], ungrouped = [] } = expect;
  const expected = new Map<number, string | undefined>(ungrouped.map((id) => [id, undefined]));
  const saved = new Map<string, string>();
  for (const [index, ids] of together.entries()) {
    expected.set(ids.at(-1) ?? 0, topicNames[index]);
    for (const { id, url } of tabs) {
      if (ids.slice(0, -1).includes(id)) saved.set(pageKey(url) ?? '', topicNames[index] ?? '');
    }
  }
  const open = tabs.filter(({ id, url }) => expected.has(id) || saved.has(pageKey(url) ?? ''));
  const sort = { tabs: open, saved, compareTexts, ai, decide };
  const { tabs: sorted, ai: outcome } = await sortTopics(sort);
  if (outcome.state === 'failed') throw new Error(outcome.message);

  const newTabs = sorted.filter(({ id }) => expected.has(id));
  const wrong = newTabs.filter(({ id, topic }) => topic !== expected.get(id));
  const right = newTabs.length - wrong.length;
  return {
    score: right / newTabs.length,
    checks: `${right} of ${newTabs.length} new tabs`,
    suggested: newTabs.flatMap(({ title, topic }) => (topic ? [`${topic}: "${title}"`] : [])),
    misses: wrong.map(
      ({ id, title }) => `"${title}" should be in ${expected.get(id) ?? 'no open topic'}`,
    ),
  };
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
