import { isRecord, readReplyList } from './model-reply';
import type { NumberedTabs } from './numbered-tabs';

export interface GroupSuggestion {
  name: string;
  tabIds: number[];
  /** Why these tabs belong together, in one sentence. */
  reason: string;
  /** The window that all the tabs are in, if the snapshots said. */
  windowId?: number;
}

const SCHEMA = '{"groups":[{"name":"string","tabIds":[1,2],"reason":"string"}]}';

export function buildGroupPrompt(tabs: NumberedTabs): string {
  return [
    'Group related browser tabs. Reply with JSON only.',
    `Shape: ${SCHEMA}`,
    'Use only the tab ids listed below. Every group needs a name, a reason, and at least two tab ids.',
    'Leave out tabs that do not belong with another tab.',
    '',
    tabs.table,
  ].join('\n');
}

export function parseGroupSuggestions(text: string, tabs: NumberedTabs): GroupSuggestion[] {
  const suggestions: GroupSuggestion[] = [];
  for (const group of readReplyList(text, 'groups')) {
    const parsed = parseGroup(group, tabs);
    if (parsed) suggestions.push(parsed);
  }
  return suggestions;
}

function parseGroup(group: unknown, tabs: NumberedTabs): GroupSuggestion | undefined {
  if (!isRecord(group)) return undefined;
  if (typeof group.name !== 'string' || group.name.trim() === '') return undefined;
  if (typeof group.reason !== 'string' || group.reason.trim() === '') return undefined;
  if (!Array.isArray(group.tabIds)) return undefined;

  const tabIds: number[] = [];
  for (const value of group.tabIds) {
    const id = tabs.find(value)?.id;
    if (id === undefined || tabIds.includes(id)) continue;
    tabIds.push(id);
  }
  if (tabIds.length < 2) return undefined;
  return {
    name: tabs.withoutNumbers(group.name),
    tabIds,
    reason: tabs.withoutNumbers(group.reason),
  };
}
