import type { TabSnapshot } from '@tab-organiser/suggestions';

/** An open tab with what nudges need on top of the rules. `url` is empty if it isn't known yet. */
export type OpenTab = TabSnapshot & {
  /** Whether it is the tab in view in its window. */
  active: boolean;
  incognito: boolean;
  /** Whether it is asleep: unloaded from memory, but still in the tab bar. */
  discarded?: boolean;
  isLoading?: boolean;
  /** False if something, such as another extension, asked Chrome to keep it awake. */
  autoDiscardable?: boolean;
  /** Shared by two tabs shown side by side. Only one of them is `active`. */
  splitViewId?: number;
};

/** The ids of the tabs the user can see: one in each window, or both halves of a split view. */
export function tabsInView(tabs: readonly OpenTab[]): Set<number> {
  const viewsInUse = new Set(
    tabs.flatMap(({ active, splitViewId }) => (active ? (splitViewId ?? []) : [])),
  );
  const isInView = ({ active, splitViewId }: OpenTab) =>
    active || (splitViewId !== undefined && viewsInUse.has(splitViewId));
  return new Set(tabs.filter(isInView).map(({ id }) => id));
}

/** Whether the address is an ordinary web page, not a blank, new-tab or browser page. */
export function isWebPage(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
