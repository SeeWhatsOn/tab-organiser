import { useEffect, useRef, useState } from 'react';
import { createAi, type ModelSettings } from '@tab-organiser/ai';
import {
  suggestTabs,
  type AiKind,
  type TabSnapshot,
  type TabSuggestions,
} from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';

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
 * Asks the chosen model about the open tabs, once per popup opening. Each kind is its own request,
 * so one can show while the next is worked on. Later changes to the tabs don't start a new request.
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

  function show(kind: AiKind, result: AiSuggestions) {
    setAi((current) => ({ ...current, [kind]: result }));
  }

  async function ask({ settings, protectedSites }: AiRequest, kinds: AiKind[]) {
    hasAsked.current = true;
    for (const kind of kinds) show(kind, { state: 'working' });
    for (const kind of kinds) {
      try {
        const suggestions = await suggestTabs({
          tabs,
          now,
          protectedSites,
          ai: createAi(settings),
          aiKinds: [kind],
        });
        const { ai: outcome } = suggestions;
        show(kind, outcome.state === 'failed' ? outcome : { state: 'done', suggestions });
      } catch (e: unknown) {
        show(kind, { state: 'failed', message: errorMessage(e) });
      }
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
