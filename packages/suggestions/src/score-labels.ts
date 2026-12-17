import type { TabSnapshot } from './tab-snapshot';

/** How well each tab was labelled. */
export type LabelScore = {
  /** 0 to 1. The share of tabs right for each label, multiplied together. */
  score: number;
  passed: number;
  total: number;
  /** What went wrong, one plain-English line each. */
  misses: string[];
};

/**
 * Scores one label for each tab, such as "work" or "home". `expected` lists the tabs that clearly
 * need each label. Leave out tabs where more than one answer is good. If any tab that needs the
 * `neverMiss` label gets another one, the whole score is 0.
 */
export function scoreLabels<Label extends string>(
  labels: ReadonlyMap<number, string>,
  expected: Record<Label, number[]>,
  tabs: TabSnapshot[],
  neverMiss?: NoInfer<Label>,
): LabelScore {
  const misses: string[] = [];
  let score = 1;
  let passed = 0;
  let total = 0;
  for (const [label, ids] of Object.entries<number[]>(expected)) {
    if (ids.length === 0) continue;
    const wrong = ids.filter((id) => labels.get(id) !== label);
    // Multiplied, not averaged, so giving every tab the same label gets nothing.
    score *= label === neverMiss && wrong.length > 0 ? 0 : 1 - wrong.length / ids.length;
    passed += ids.length - wrong.length;
    total += ids.length;
    for (const id of wrong) {
      const got = labels.get(id);
      const title = tabs.find((tab) => tab.id === id)?.title ?? `tab ${id}`;
      misses.push(`"${title}" should be ${label}, ${got ? `not ${got}` : 'but got no answer'}`);
    }
  }
  return { score, passed, total, misses };
}
