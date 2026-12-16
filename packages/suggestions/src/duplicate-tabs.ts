import type { TabSnapshot } from './tab-snapshot';

/** Open tabs with exactly the same URL. */
export type DuplicateSet = {
  url: string;
  /** Every copy, including protected ones. */
  tabIds: number[];
  keepId: number;
  /** Copies that are safe to park or close. */
  extraIds: number[];
};

/** Protected tabs win, then the most recently used, then the lowest id. `copies` must be non-empty. */
export function pickKeeper(copies: TabSnapshot[], protectedIds: Set<number>): TabSnapshot {
  return copies.toSorted(
    (a, b) =>
      Number(protectedIds.has(b.id)) - Number(protectedIds.has(a.id)) ||
      (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0) ||
      a.id - b.id,
  )[0]!;
}

/** Finds tabs that share a URL. Only tabs that `canPick` allows are listed as extras. */
export function findDuplicates(
  tabs: TabSnapshot[],
  protectedIds: Set<number>,
  canPick: (tab: TabSnapshot) => boolean,
): DuplicateSet[] {
  const byUrl = Map.groupBy(tabs, (tab) => tab.url);
  return [...byUrl].flatMap(([url, copies]) => {
    if (copies.length < 2) return [];
    const keeper = pickKeeper(copies, protectedIds);
    return {
      url,
      tabIds: copies.map((copy) => copy.id),
      keepId: keeper.id,
      extraIds: copies.filter((copy) => copy !== keeper && canPick(copy)).map((copy) => copy.id),
    };
  });
}
