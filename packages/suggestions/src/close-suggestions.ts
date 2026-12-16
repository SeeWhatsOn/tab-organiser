import { formatTabAge } from './tab-age';
import type { TabSnapshot } from './tab-snapshot';

/** A tab to close, and why. */
export interface CloseSuggestion {
  tabId: number;
  title: string;
  reason: string;
}

/** True for tabs that must never be closed: pinned, or playing audio. */
export function isProtected(tab: Pick<TabSnapshot, 'pinned' | 'audible'>): boolean {
  return tab.pinned || tab.audible;
}

/** Protected tabs win, then the most recently used, then the lowest id. `copies` must be non-empty. */
function pickKeeper(copies: TabSnapshot[]): TabSnapshot {
  return copies.toSorted(
    (a, b) =>
      Number(isProtected(b)) - Number(isProtected(a)) ||
      (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0) ||
      a.id - b.id,
  )[0]!;
}

function findDuplicates(tabs: TabSnapshot[]) {
  const byUrl = new Map<string, TabSnapshot[]>();
  for (const tab of tabs) {
    byUrl.set(tab.url, [...(byUrl.get(tab.url) ?? []), tab]);
  }

  const extraReasons = new Map<number, string>();
  const keeperIds = new Set<number>();
  for (const copies of byUrl.values()) {
    if (copies.length < 2) continue;
    const keeper = pickKeeper(copies);
    keeperIds.add(keeper.id);
    for (const copy of copies) {
      if (copy !== keeper) extraReasons.set(copy.id, `Duplicate of "${keeper.title}"`);
    }
  }
  return { extraReasons, keeperIds };
}

/** Suggests closing stale tabs and extra copies, but never pinned tabs or tabs playing audio. */
export function suggestClosing(
  tabs: TabSnapshot[],
  now: number,
  staleAfterMs: number,
): CloseSuggestion[] {
  const { extraReasons, keeperIds } = findDuplicates(tabs);
  const suggestions: CloseSuggestion[] = [];

  for (const tab of tabs) {
    if (isProtected(tab)) continue;

    const duplicateReason = extraReasons.get(tab.id);
    const isStale = tab.lastAccessed !== undefined && now - tab.lastAccessed >= staleAfterMs;

    if (duplicateReason) {
      suggestions.push({ tabId: tab.id, title: tab.title, reason: duplicateReason });
    } else if (isStale && !keeperIds.has(tab.id)) {
      suggestions.push({
        tabId: tab.id,
        title: tab.title,
        reason: `Last opened ${formatTabAge(tab.lastAccessed, now)}`,
      });
    }
  }
  return suggestions;
}
