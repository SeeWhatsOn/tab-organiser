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
  const value = extractJson(text);
  if (!isRecord(value) || !Array.isArray(value.groups)) {
    throw new Error('Model reply JSON did not match {"groups":[...]}.');
  }

  const known = new Set(tabs.map((tab) => tab.id));
  const suggestions: GroupSuggestion[] = [];
  for (const group of value.groups) {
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

function asId(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^[0-9]+$/.test(value)) return Number(value);
  return undefined;
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const source = fenced?.[1] ?? text;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('Model reply did not contain a JSON object.');
  }
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch {
    throw new Error('Model reply did not contain a JSON object.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
