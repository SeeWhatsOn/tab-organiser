/** The facts about one open tab that suggestions are based on. */
export interface TabSnapshot {
  id: number;
  url: string;
  title: string;
  lastAccessed?: number;
  pinned: boolean;
  audible: boolean;
  /** Leave out if unknown. Tabs in different windows are never put in one group. */
  windowId?: number;
  /** Whether the tab is already in a Chrome tab group. */
  isGrouped?: boolean;
}
