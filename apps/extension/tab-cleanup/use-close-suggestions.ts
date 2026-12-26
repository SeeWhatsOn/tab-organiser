import { useEffect, useState } from 'react';
import { suggestTabs, type CloseSuggestion } from '@tab-organiser/suggestions';
import { toSnapshot } from '../open-tabs/tab-details';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import type { OpenTabsView } from '../open-tabs/use-open-tabs';
import { hoursToMs } from './age-threshold';

/**
 * Suggests which tabs to close, using rules only, so nothing is sent to a model. Undefined
 * until the tabs have been checked, and for as long as a setting it needs can't be read.
 */
export function useCloseSuggestions(
  { tabs, now }: OpenTabsView,
  staleAfterHours: number | undefined,
  protectedSites: string[] | undefined,
  showError: ShowError,
): CloseSuggestion[] | undefined {
  const [suggestions, setSuggestions] = useState<CloseSuggestion[]>();

  useEffect(() => {
    // No tabs means they haven't been read yet.
    if (tabs.length === 0 || staleAfterHours === undefined || !protectedSites) return;
    let isCurrent = true;
    suggestTabs({
      tabs: tabs.flatMap(toSnapshot),
      now,
      staleAfterMs: hoursToMs(staleAfterHours),
      protectedSites,
    })
      .then(({ close }) => {
        if (isCurrent) setSuggestions(close);
      })
      .catch((e: unknown) => showError(`Could not make suggestions: ${errorMessage(e)}`));
    return () => {
      isCurrent = false;
    };
  }, [tabs, now, staleAfterHours, protectedSites, showError]);

  return tabs.length > 0 ? suggestions : undefined;
}
