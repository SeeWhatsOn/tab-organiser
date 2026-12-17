import { useEffect, useRef, useState } from 'react';
import { createAi, type ModelSettings } from '@tab-organiser/ai';
import {
  replaceTabId,
  suggestTabs,
  type AiKind,
  type TabSnapshot,
  type TabSuggestions,
} from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';
import { sortOpenTabs } from './sort-open-tabs';
import { unsentSites } from './unsent-sites';
import { useReplacedTabs } from '../tab-cleanup/use-replaced-tabs';

/** What the AI suggested for one kind, and how far it has got. Close suggestions use rules only. */
export type AiSuggestions =
  | { state: 'waiting' }
  | { state: 'working' }
  | { state: 'failed'; message: string }
  | { state: 'done'; suggestions: Omit<TabSuggestions, 'close' | 'ai'> };

/** What to ask about. Left undefined until the model is ready and the settings have been read. */
export type AiRequest = { settings: ModelSettings; protectedSites: string[] };

const WAITING: AiSuggestions = { state: 'waiting' };

/**
 * How long to wait for one kind before sending the next too, so one that stalls can't hold up the
 * rest. Not all at once, because Gemini Nano answers one request at a time, and the wait counts
 * towards each request's time limit.
 */
const HEAD_START_MS = 10_000;

/**
 * Asks the chosen model about the open tabs, once per popup opening. Each kind is its own request,
 * so one can show while another is worked on, and one that fails or stalls doesn't stop the rest. Later changes to the tabs don't start a new request.
 */
export function useAiSuggestions(
  tabs: TabSnapshot[],
  now: number,
  request: AiRequest | undefined,
): { ai: Record<AiKind, AiSuggestions>; retry(kind: AiKind): void } {
  const [ai, setAi] = useState<Record<AiKind, AiSuggestions>>({
    groups: WAITING,
    merges: WAITING,
    readLater: WAITING,
  });
  const hasAsked = useRef(false);
  /** Tabs that got a new id, oldest first, for answers about the old ids that arrive later. */
  const replacedIds = useRef<[oldId: number, newId: number][]>([]);

  useReplacedTabs((oldId, newId) => {
    replacedIds.current.push([oldId, newId]);
    setAi(({ groups, merges, readLater }) => ({
      groups: followTab(groups, oldId, newId),
      merges: followTab(merges, oldId, newId),
      readLater: followTab(readLater, oldId, newId),
    }));
  });

  function show(kind: AiKind, result: AiSuggestions) {
    const upToDate = replacedIds.current.reduce((shown, ids) => followTab(shown, ...ids), result);
    setAi((current) => ({ ...current, [kind]: upToDate }));
  }

  async function askFor(kind: AiKind, { settings, protectedSites }: AiRequest) {
    try {
      const suggestions =
        kind === 'groups'
          ? await suggestTopicGroups()
          : await suggestTabs({
              tabs,
              now,
              protectedSites,
              unsentSites: unsentSites(settings, protectedSites),
              ai: createAi(settings),
              aiKinds: [kind],
            });
      const { ai: outcome } = suggestions;
      show(kind, outcome.state === 'failed' ? outcome : { state: 'done', suggestions });
    } catch (e: unknown) {
      show(kind, { state: 'failed', message: errorMessage(e) });
    }
  }

  async function ask(about: AiRequest, kinds: AiKind[]) {
    hasAsked.current = true;
    for (const kind of kinds) show(kind, { state: 'working' });
    for (const kind of kinds) {
      const headStart = new Promise((resolve) => setTimeout(resolve, HEAD_START_MS));
      await Promise.race([askFor(kind, about), headStart]);
    }
  }

  // No cleanup: React can run this twice, and cancelling would throw away the only answer.
  useEffect(() => {
    if (request && tabs.length > 0 && !hasAsked.current) {
      void ask(request, ['merges', 'groups', 'readLater']);
    }
  });

  function retry(kind: AiKind) {
    if (request) void ask(request, [kind]);
  }

  return { ai, retry };
}

function followTab(ai: AiSuggestions, oldId: number, newId: number): AiSuggestions {
  if (ai.state !== 'done') return ai;
  return { ...ai, suggestions: replaceTabId(ai.suggestions, oldId, newId) };
}

// Groups come from topics, so there is one set of groups and each page is sent only once.
async function suggestTopicGroups(): Promise<Omit<TabSuggestions, 'close'>> {
  const { groups, ai } = await sortOpenTabs();
  return { groups, merges: [], readLater: [], ai };
}
