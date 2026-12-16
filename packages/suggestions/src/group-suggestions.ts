import { asId, isRecord, readReplyList } from './model-reply';
import type { TabSnapshot } from './tab-snapshot';

export interface GroupSuggestion {
  name: string;
  tabIds: number[];
  reason: string;
  /** The window that all the tabs are in, if the snapshots said. */
  windowId?: number;
}

export interface GroupExpectation {
  tabIds: number[];
}

export interface GroupScore {
  matched: number;
  total: number;
  misses: string[];
}

const SCHEMA = '{"groups":[{"name":"string","tabIds":[1,2],"reason":"string"}]}';

export function buildGroupPrompt(tabs: TabSnapshot[]): string {
  const lines = tabs.map((tab) => `${tab.id}\t${tab.title}\t${tab.url}`);
  return [
    'Group related browser tabs. Reply with JSON only.',
    `Shape: ${SCHEMA}`,
    'Use only the tab ids listed below. Every group needs a name, a reason, and at least two tab ids.',
    'Leave out tabs that do not belong with another tab.',
    '',
    'id\ttitle\turl',
    ...lines,
  ].join('\n');
}

export function parseGroupSuggestions(text: string, tabs: TabSnapshot[]): GroupSuggestion[] {
  const known = new Set(tabs.map((tab) => tab.id));
  const suggestions: GroupSuggestion[] = [];
  for (const group of readReplyList(text, 'groups')) {
    const parsed = parseGroup(group, known);
    if (parsed) suggestions.push(parsed);
  }
  return suggestions;
}

export function scoreGroupSuggestions(
  actual: GroupSuggestion[],
  expected: GroupExpectation[],
): GroupScore {
  const misses: string[] = [];
  let matched = 0;
  for (const expectation of expected) {
    const hit = actual.some((group) => expectation.tabIds.every((id) => group.tabIds.includes(id)));
    if (hit) matched += 1;
    else misses.push(`missing a group that contains tabs ${expectation.tabIds.join(', ')}`);
  }
  return { matched, total: expected.length, misses };
}

function parseGroup(group: unknown, known: Set<number>): GroupSuggestion | undefined {
  if (!isRecord(group)) return undefined;
  if (typeof group.name !== 'string' || group.name.trim() === '') return undefined;
  if (typeof group.reason !== 'string' || group.reason.trim() === '') return undefined;
  if (!Array.isArray(group.tabIds)) return undefined;

  const tabIds: number[] = [];
  for (const id of group.tabIds) {
    const numeric = asId(id);
    if (numeric === undefined || !known.has(numeric) || tabIds.includes(numeric)) continue;
    tabIds.push(numeric);
  }
  if (tabIds.length < 2) return undefined;
  return { name: group.name, tabIds, reason: group.reason };
}
