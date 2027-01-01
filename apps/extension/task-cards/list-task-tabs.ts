import { isSameTask, type TaskCard } from '@tab-organiser/suggestions';
import type { Session } from '../sessions/session-list';

type Page = { url: string; title: string };
type PageWithTask = Page & { task?: string };

/** One page of a task. It can be open and saved at once, because reopening keeps a session. */
export type TaskTab = Page & {
  /** How many tabs have it open now, whatever their task. */
  liveCount: number;
  isSaved: boolean;
};

/** Everything that is open or saved. */
export type TaskTabSources = {
  cards: readonly Pick<TaskCard, 'id' | 'name'>[];
  openTabs: readonly PageWithTask[];
  sessions: readonly (Pick<Session, 'cardId' | 'task'> & { pages: readonly Page[] })[];
  parkedTabs: readonly PageWithTask[];
  readLater: readonly Page[];
};

/** The pages of each task by card id, and those that are on no card. */
export type TaskTabLists = { byCard: Map<string, TaskTab[]>; withoutTask: TaskTab[] };

/** Lists each task's pages once, open ones first. Every open or saved page is in some list. */
export function listTaskTabs({
  cards,
  openTabs,
  sessions,
  parkedTabs,
  readLater,
}: TaskTabSources): TaskTabLists {
  const all = [...openTabs, ...sessions.flatMap(({ pages }) => pages), ...parkedTabs, ...readLater];
  const rows = new Map<string, TaskTab>();
  for (const { url, title } of all) {
    if (!rows.has(url)) rows.set(url, { url, title, liveCount: 0, isSaved: false });
  }
  const liveCounts = new Map<string, number>();
  for (const { url } of openTabs) liveCounts.set(url, (liveCounts.get(url) ?? 0) + 1);
  const savedUrls = new Set(all.slice(openTabs.length).map(({ url }) => url));
  for (const row of rows.values()) {
    row.liveCount = liveCounts.get(row.url) ?? 0;
    row.isSaved = savedUrls.has(row.url);
  }

  const onACard = new Set<string>();
  const byCard = new Map<string, TaskTab[]>();
  for (const { id, name } of cards) {
    const hasTask = ({ task }: PageWithTask) => isSameTask(task, name);
    const urls = new Set(
      [
        ...openTabs.filter(hasTask),
        ...sessions
          .filter(({ cardId, task }) => cardId === id || isSameTask(task, name))
          .flatMap(({ pages }) => pages),
        ...parkedTabs.filter(hasTask),
      ].map(({ url }) => url),
    );
    for (const url of urls) onACard.add(url);
    byCard.set(
      id,
      [...urls].flatMap((url) => rows.get(url) ?? []),
    );
  }
  return { byCard, withoutTask: [...rows.values()].filter(({ url }) => !onACard.has(url)) };
}
