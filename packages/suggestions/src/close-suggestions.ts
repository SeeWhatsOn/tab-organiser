import { checkTabs, type CheckTabsInput } from './check-tabs';
import { formatTabAge } from './tab-age';

/** A tab to close, and why. */
export interface CloseSuggestion {
  tabId: number;
  title: string;
  reason: string;
}

/** Suggests closing stale tabs and extra copies. Which tabs those are comes from `checkTabs`. */
export function suggestClosing(
  input: Pick<CheckTabsInput, 'tabs' | 'now' | 'staleAfterMs' | 'protectedSites'>,
): CloseSuggestion[] {
  const { staleIds, duplicates } = checkTabs(input);
  const titles = new Map(input.tabs.map((tab) => [tab.id, tab.title]));
  const stale = new Set(staleIds);
  const keeperIds = new Set(duplicates.map((set) => set.keepId));
  const keeperOf = new Map(
    duplicates.flatMap((set) => set.extraIds.map((id) => [id, set.keepId] as const)),
  );

  return input.tabs.flatMap(({ id, title, lastAccessed }) => {
    const keeperId = keeperOf.get(id);
    if (keeperId !== undefined) {
      return { tabId: id, title, reason: `Duplicate of "${titles.get(keeperId)}"` };
    }
    // Closing the kept copy too would lose the page.
    if (!stale.has(id) || keeperIds.has(id)) return [];
    return { tabId: id, title, reason: `Last opened ${formatTabAge(lastAccessed, input.now)}` };
  });
}
