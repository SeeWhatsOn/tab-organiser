import type { Ai } from '@tab-organiser/ai/ai-function';
import { suggestClosing, type CloseSuggestion } from './close-suggestions';
import { buildGroupPrompt, parseGroupSuggestions, type GroupSuggestion } from './group-suggestions';
import { isGroupable, keepGroupable } from './groupable-tabs';
import type { TabSnapshot } from './tab-snapshot';

/** What `suggestTabs` needs. Without `ai`, only the rule-based suggestions are made. */
export type SuggestTabsInput = {
  tabs: TabSnapshot[];
  now: number;
  /** How long a tab can go unused before it counts as stale. Seven days if left out. */
  staleAfterMs?: number;
  /** Sites whose tabs are never suggested for closing, such as `example.com`. */
  protectedSites?: string[];
  ai?: Ai;
};

/** How the AI part went. If it failed, the rule-based suggestions are still there. */
export type AiOutcome = { state: 'off' } | { state: 'done' } | { state: 'failed'; message: string };

/** Suggestions by kind. Nothing here has been acted on. */
export type TabSuggestions = {
  close: CloseSuggestion[];
  groups: GroupSuggestion[];
  ai: AiOutcome;
};

/** Suggests what to do with the open tabs, using rules and, if given, a model. */
export async function suggestTabs({
  tabs,
  now,
  staleAfterMs,
  protectedSites,
  ai,
}: SuggestTabsInput): Promise<TabSuggestions> {
  const close = suggestClosing({ tabs, now, staleAfterMs, protectedSites });
  if (!ai) return { close, groups: [], ai: { state: 'off' } };
  try {
    const groups = await askForGroups(ai, tabs.filter(isGroupable));
    return { close, groups: keepGroupable(groups, tabs), ai: { state: 'done' } };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    return { close, groups: [], ai: { state: 'failed', message } };
  }
}

/** Asks for groups, and asks once more if the reply can't be read. A failed call isn't retried. */
async function askForGroups(ai: Ai, tabs: TabSnapshot[]): Promise<GroupSuggestion[]> {
  if (tabs.length < 2) return [];
  const prompt = buildGroupPrompt(tabs);
  const reply = await ai(prompt);
  try {
    return parseGroupSuggestions(reply, tabs);
  } catch (e: unknown) {
    // Models run at temperature 0, so the same prompt would usually get the same bad reply.
    const problem = e instanceof Error ? e.message : String(e);
    const secondReply = await ai(`${prompt}\n\nYour last reply could not be used. ${problem}`);
    return parseGroupSuggestions(secondReply, tabs);
  }
}
