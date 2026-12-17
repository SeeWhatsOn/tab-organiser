import type { GroupSuggestion } from './group-suggestions';
import type { TabSnapshot } from './tab-snapshot';

/** What clearly matters about grouping a list of tabs. Anything not listed is not scored. */
export type GroupExpectation = {
  /** Each list is two or more tabs that must share a group. Part marks if only some do. */
  together?: number[][];
  /** Each list is tabs of which no two may share a group. */
  apart?: number[][];
  /** Tabs that must not be in any group. */
  ungrouped?: number[];
};

/** How well a grouping met the expectation. */
export type GroupScore = {
  /** 0 to 1. The share of `joined` checks passed, times the share of `separate` checks passed. */
  score: number;
  joined: CheckCount;
  separate: CheckCount;
  /** What went wrong, one plain-English line each. */
  misses: string[];
};

type CheckCount = { passed: number; total: number };

/** Scores suggested groups against what the tab list calls for. */
export function scoreGroups(
  groups: GroupSuggestion[],
  { together = [], apart = [], ungrouped = [] }: GroupExpectation,
  tabs: TabSnapshot[],
): GroupScore {
  const joinedSets = together.map((ids) => scoreTogether(groups, ids, tabs));
  const joined = {
    passed: joinedSets.reduce((sum, set) => sum + set.passed, 0),
    total: joinedSets.reduce((sum, set) => sum + set.total, 0),
  };

  const apartMisses = apart.flatMap((ids) => {
    const mixed = groups.flatMap((group) => {
      const shared = ids.filter((id) => group.tabIds.includes(id));
      return shared.length > 1 ? [`${names(shared, tabs)} in "${group.name}"`] : [];
    });
    return mixed.length > 0 ? [`Should be apart: ${mixed.join('; ')}`] : [];
  });

  const ungroupedMisses = ungrouped.flatMap((id) => {
    const group = groups.find(({ tabIds }) => tabIds.includes(id));
    return group ? [`Should be left out: ${names([id], tabs)} is in "${group.name}"`] : [];
  });

  const separateMisses = [...apartMisses, ...ungroupedMisses];
  const separateTotal = apart.length + ungrouped.length;
  const separate = { passed: separateTotal - separateMisses.length, total: separateTotal };
  return {
    // Multiplied, not averaged. One big group passes every `joined` check and no groups at all
    // passes every `separate` check, so an average would give both half marks.
    score: share(joined) * share(separate),
    joined,
    separate,
    misses: [...joinedSets.flatMap((set) => set.miss ?? []), ...separateMisses],
  };
}

/** Part marks: a set of four tabs has three to win, one for each tab that joins another. */
function scoreTogether(
  groups: GroupSuggestion[],
  ids: number[],
  tabs: TabSnapshot[],
): CheckCount & { miss?: string } {
  const total = ids.length - 1;
  let best: { name: string; found: number[] } = { name: '', found: [] };
  for (const { name, tabIds } of groups) {
    const found = ids.filter((id) => tabIds.includes(id));
    if (found.length > best.found.length) best = { name, found };
  }
  if (best.found.length < 2) {
    return { passed: 0, total, miss: `Should be together: ${names(ids, tabs)}` };
  }
  const passed = best.found.length - 1;
  if (passed === total) return { passed, total };
  const leftOut = ids.filter((id) => !best.found.includes(id));
  return { passed, total, miss: `Should also be in "${best.name}": ${names(leftOut, tabs)}` };
}

function share({ passed, total }: CheckCount): number {
  return total === 0 ? 1 : passed / total;
}

function names(ids: number[], tabs: TabSnapshot[]): string {
  return ids.map((id) => `"${tabs.find((tab) => tab.id === id)?.title ?? `tab ${id}`}"`).join(', ');
}
