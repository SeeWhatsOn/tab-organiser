import type { Ai } from '@tab-organiser/ai/ai-function';
import { checkTabs } from './check-tabs';
import { suggestClosing, type CloseSuggestion } from './close-suggestions';
import { buildGroupPrompt, parseGroupSuggestions, type GroupSuggestion } from './group-suggestions';
import { isGroupable, keepGroupable } from './groupable-tabs';
import {
  buildMergePrompt,
  buildMerges,
  findMergeCandidates,
  parseHarmlessParams,
  type MergeSuggestion,
} from './merge-suggestions';
import { numberTabs } from './numbered-tabs';
import {
  buildReadLaterPrompt,
  findReadable,
  parseReadLaterHints,
  type ReadLaterHint,
} from './read-later-hints';
import type { TabSnapshot } from './tab-snapshot';

/** The suggestions by kind that come from the AI. */
type AiResults = {
  groups: GroupSuggestion[];
  merges: MergeSuggestion[];
  readLater: ReadLaterHint[];
};

/** A kind of suggestion that needs the AI. Each kind is its own request. */
export type AiKind = keyof AiResults;

const ALL_AI_KINDS: AiKind[] = ['groups', 'merges', 'readLater'];

/** What `suggestTabs` needs. Without `ai`, only the rule-based suggestions are made. */
export type SuggestTabsInput = {
  tabs: TabSnapshot[];
  now: number;
  /** How long a tab can go unused before it counts as stale. Seven days if left out. */
  staleAfterMs?: number;
  /** Sites whose tabs are never suggested for closing, such as `example.com`. */
  protectedSites?: string[];
  ai?: Ai;
  /** What to ask the AI for. Everything if left out. */
  aiKinds?: AiKind[];
};

/** How the AI part went. If one kind failed, the other kinds and the rules still have results. */
export type AiOutcome = { state: 'off' } | { state: 'done' } | { state: 'failed'; message: string };

/** Suggestions by kind. Nothing here has been acted on. */
export type TabSuggestions = AiResults & {
  close: CloseSuggestion[];
  ai: AiOutcome;
};

/** Suggests what to do with the open tabs, using rules and, if given, a model. */
export async function suggestTabs({
  tabs,
  now,
  staleAfterMs,
  protectedSites,
  ai,
  aiKinds = ALL_AI_KINDS,
}: SuggestTabsInput): Promise<TabSuggestions> {
  const close = suggestClosing({ tabs, now, staleAfterMs, protectedSites });
  const results: AiResults = { groups: [], merges: [], readLater: [] };
  if (!ai) return { close, ...results, ai: { state: 'off' } };

  const protectedIds = new Set(checkTabs({ tabs, now, protectedSites }).protectedIds);
  let outcome: AiOutcome = { state: 'done' };
  // One at a time, because a model on this computer can only work on one prompt anyway.
  for (const kind of aiKinds) {
    try {
      Object.assign(results, await askFor(kind, ai, tabs, protectedIds));
    } catch (e: unknown) {
      if (outcome.state !== 'failed') outcome = { state: 'failed', message: messageOf(e) };
    }
  }
  return { close, ...results, ai: outcome };
}

/** Asks for one kind of suggestion. Skips the model when no tabs fit. */
async function askFor(
  kind: AiKind,
  ai: Ai,
  tabs: TabSnapshot[],
  protectedIds: Set<number>,
): Promise<Partial<AiResults>> {
  switch (kind) {
    case 'groups': {
      const groupable = tabs.filter(isGroupable);
      if (groupable.length < 2) return {};
      const numbered = numberTabs(groupable);
      const groups = await askTwice(ai, buildGroupPrompt(numbered), (reply) =>
        parseGroupSuggestions(reply, numbered),
      );
      return { groups: keepGroupable(groups, tabs) };
    }
    case 'merges': {
      const candidates = findMergeCandidates(tabs, protectedIds);
      const questions = candidates.flatMap((set) => set.questions);
      const harmless =
        questions.length > 0
          ? await askTwice(ai, buildMergePrompt(questions), parseHarmlessParams)
          : new Map<number, string>();
      return { merges: buildMerges(candidates, harmless, tabs, protectedIds) };
    }
    case 'readLater': {
      const readable = findReadable(tabs, protectedIds);
      if (readable.length === 0) return {};
      const numbered = numberTabs(readable);
      const readLater = await askTwice(ai, buildReadLaterPrompt(numbered), (reply) =>
        parseReadLaterHints(reply, numbered),
      );
      return { readLater };
    }
  }
}

/** Sends a prompt, and sends it once more if the reply can't be read. A failed call isn't retried. */
async function askTwice<T>(ai: Ai, prompt: string, parse: (reply: string) => T): Promise<T> {
  const reply = await ai(prompt);
  try {
    return parse(reply);
  } catch (e: unknown) {
    // Models run at temperature 0, so the same prompt would usually get the same bad reply.
    return parse(await ai(`${prompt}\n\nYour last reply could not be used. ${messageOf(e)}`));
  }
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
