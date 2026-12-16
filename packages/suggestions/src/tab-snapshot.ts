/** The facts about one open tab that suggestions are based on. */
export interface TabSnapshot {
  id: number;
  url: string;
  title: string;
  lastAccessed?: number;
  pinned: boolean;
  audible: boolean;
  /** What the tab is about, if it has been sorted into a topic. */
  topic?: string;
}
