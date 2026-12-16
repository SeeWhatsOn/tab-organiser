import { useEffect, useRef, useState } from 'react';
import { createAi, type ModelSettings } from '@tab-organiser/ai';
import { suggestTabs, type TabSnapshot, type TabSuggestions } from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';

/** Everything the AI suggested, and how far it has got. Close suggestions come from rules instead. */
export type AiSuggestions =
  | { state: 'waiting' }
  | { state: 'working' }
  | { state: 'failed'; message: string }
  | { state: 'done'; suggestions: Omit<TabSuggestions, 'close' | 'ai'> };

/**
 * Asks the chosen model about the open tabs, once per popup opening. Pass `settings` only once the
 * model is ready. Later changes to the tabs don't start a new request.
 */
export function useAiSuggestions(
  tabs: TabSnapshot[],
  now: number,
  settings: ModelSettings | undefined,
): { ai: AiSuggestions; retry(): void } {
  const [ai, setAi] = useState<AiSuggestions>({ state: 'waiting' });
  const hasAsked = useRef(false);

  function ask(chosen: ModelSettings) {
    hasAsked.current = true;
    setAi({ state: 'working' });
    suggestTabs({ tabs, now, ai: createAi(chosen) })
      .then((suggestions) =>
        setAi(suggestions.ai.state === 'failed' ? suggestions.ai : { state: 'done', suggestions }),
      )
      .catch((e: unknown) => setAi({ state: 'failed', message: errorMessage(e) }));
  }

  // No cleanup: React can run this twice, and cancelling would throw away the only answer.
  useEffect(() => {
    if (settings && tabs.length > 0 && !hasAsked.current) ask(settings);
  });

  function retry() {
    if (settings) ask(settings);
  }

  return { ai, retry };
}
