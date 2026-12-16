import type { TabSnapshot } from '@tab-organiser/suggestions';

/** An open tab with what nudges need on top of the rules. `url` is empty if it isn't known yet. */
export type OpenTab = TabSnapshot & {
  /** Whether it is the tab in view in its window. */
  active: boolean;
  incognito: boolean;
};

/** Whether the address is an ordinary web page, not a blank, new-tab or browser page. */
export function isWebPage(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
