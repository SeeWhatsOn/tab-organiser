import { suggestTabs, type TabSnapshot } from '@tab-organiser/suggestions';
import { scoreGroups, type GroupExpectation } from '@tab-organiser/suggestions/evals';
import type { Ai } from '@tab-organiser/ai';

// Fixed, so every run gets the same input.
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);

/** A made-up tab list that tests which tabs get grouped. */
export type GroupCase = {
  kind: 'groups';
  name: string;
  tabs: TabSnapshot[];
  expect: GroupExpectation;
};

/** Every kind of case. Merge hints (#9) and topic sorting (#30) add a kind here and in `runCase`. */
export type EvalCase = GroupCase;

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

/** Runs one case against a model. Throws if the model gives no usable answer. */
export function runCase(evalCase: EvalCase, ai: Ai): Promise<CaseResult> {
  switch (evalCase.kind) {
    case 'groups':
      return runGroupCase(evalCase, ai);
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
