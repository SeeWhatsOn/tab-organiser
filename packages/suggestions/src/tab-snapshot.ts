/** The facts about one open tab that suggestions are based on. */
export interface TabSnapshot {
  id: number;
  url: string;
  title: string;
  lastAccessed?: number;
  pinned: boolean;
  audible: boolean;
  /** Incognito tabs are never sent to a model, whichever one it is. */
  incognito?: boolean;
  /** What the tab is about, if it has been sorted into a topic. */
  topic?: string;
  /** Leave out if unknown. Tabs in different windows are never put in one group. */
  windowId?: number;
  /** Whether the tab is already in a Chrome tab group. */
  isGrouped?: boolean;
}
