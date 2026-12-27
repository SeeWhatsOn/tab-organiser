import { isSameTask } from '@tab-organiser/suggestions';
import type { SharedValue } from '../saved-values/saved-value';

/**
 * Where a page was, kept so a session can come back as it was left. Chrome's window and tab ids
 * change after a restart, so this keeps orders instead.
 */
export type PagePlace = {
  /** The window's place among the windows saved, from 0. */
  window: number;
  /** The tab's place in its window, from 0. */
  index: number;
};

/** One page of a session. The same page can be in several sessions. */
export type SessionPage = {
  url: string;
  title: string;
  place?: PagePlace;
  /** The Chrome tab group the page was in. */
  group?: { title: string; color: string };
  /** Starred on the parked list before it moved into a session. Kept so nothing is lost. */
  starred?: true;
};

/** One piece of work: a name, a summary and its pages. Sessions never expire. */
export type Session = {
  id: string;
  name: string;
  /** Empty until a summary is written. */
  summary: string;
  /** Milliseconds since the epoch. */
  createdAt: number;
  pages: SessionPage[];
  /** Set while the session is a focus that is on: its pages were set aside to focus on others. */
  focus?: { startedAt: number };
  /** The task it was saved for, so saving that task again finds it. */
  task?: string;
  /** The card of that task. Stays when the card is deleted, so none is made for it again. */
  cardId?: string;
  /** When its task was last saved, if that was after `createdAt` or by Autopilot. */
  savedAt?: number;
  /** How many more times to ask the AI for a summary. Missing if none is needed. */
  summaryTriesLeft?: number;
  /** Set if its tab group had no name, so the AI may name the session. */
  needsTitle?: true;
};

/** How often the AI is asked for one summary before giving up. */
const SUMMARY_TRIES = 3;

/** One task to save: its pages, and the name for a new session. */
export type TaskToSave = Pick<Session, 'name' | 'pages'> & { task: string; needsTitle?: boolean };

/** What is needed to save a new session. */
export type NewSession = Pick<Session, 'name' | 'pages'> &
  Partial<Pick<Session, 'summary' | 'focus'>>;

/** The saved sessions. */
export type SessionList = {
  /** The latest saved first. Throws if what is saved is damaged. */
  list(): Promise<Session[]>;
  add(session: NewSession, now: number): Promise<Session>;
  /**
   * Adds the pages to the session of this task, or to a new one. `earlier` is that session as it
   * was before.
   */
  saveTask(task: TaskToSave, now: number): Promise<{ session: Session; earlier?: Session }>;
  rename(id: string, name: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Replaces the sessions with what `edit` returns. Return the same array to save nothing. */
  change(edit: (sessions: Session[]) => Session[]): Promise<void>;
};

const DAMAGED =
  'Your sessions are damaged, so nothing was changed. They are still saved on this computer.';

/** Creates the session list on top of a store. `newId` makes each session's id. */
export function createSessionList(store: SharedValue, newId: () => string): SessionList {
  function change(edit: (sessions: Session[]) => Session[]): Promise<void> {
    return store.inTurn(async () => {
      const { sessions: before, unreadable, badPages } = await readStored(store);
      const after = edit(before);
      if (after === before) return;
      // Sessions and pages that can't be read are saved again as they were, so a change never
      // deletes them. A page goes only when its session is deleted.
      const withBadPages = after.map((session) => {
        const bad = badPages.get(session.id);
        return bad ? { ...session, pages: [...session.pages, ...bad] } : session;
      });
      await store.set([...unreadable, ...withBadPages]);
    });
  }

  return {
    change,

    list: async () =>
      (await readStored(store)).sessions.toSorted((a, b) => lastSaved(b) - lastSaved(a)),

    async add({ name, pages, summary = '', focus }, now) {
      const session: Session = {
        id: newId(),
        name: name.trim(),
        summary,
        createdAt: now,
        pages: uniquePages(pages),
        ...(focus && { focus }),
      };
      await change((sessions) => [...sessions, session]);
      return session;
    },

    async saveTask({ task, name, pages, needsTitle }, now) {
      const id = newId();
      let result: { session: Session; earlier?: Session } | undefined;
      await change((sessions) => {
        const earlier = findForTask(sessions, { task, pages, needsTitle });
        const session: Session = {
          ...(earlier ?? { id, name: name.trim(), summary: '', createdAt: now, task }),
          // All the pages are kept, because only some of the session may have been open.
          pages: uniquePages([...pages, ...(earlier?.pages ?? [])]),
          savedAt: now,
          summaryTriesLeft: SUMMARY_TRIES,
          ...(needsTitle && !earlier && { needsTitle }),
        };
        result = { session, ...(earlier && { earlier }) };
        return earlier
          ? sessions.map((each) => (each === earlier ? session : each))
          : [...sessions, session];
      });
      if (!result) throw new Error('The session could not be saved.');
      return result;
    },

    async rename(id, name) {
      const newName = name.trim();
      if (!newName) throw new Error('Give the session a name.');
      await change((sessions) =>
        sessions.map((session) => {
          if (session.id !== id) return session;
          // The user's name stays, so the AI must not replace it.
          const { needsTitle: _, ...rest } = session;
          return { ...rest, name: newName };
        }),
      );
    },

    remove: (id) => change((sessions) => sessions.filter((session) => session.id !== id)),
  };
}

function lastSaved({ savedAt, createdAt }: Session): number {
  return savedAt ?? createdAt;
}

/**
 * The session to add to. The one that shares a page comes first, because groups without a name go by
 * the title of a page, and unrelated ones can have the same. One saved without a name never joins a
 * session on its title alone.
 */
function findForTask(
  sessions: readonly Session[],
  {
    task,
    pages,
    needsTitle,
  }: { task: string; pages: readonly SessionPage[]; needsTitle?: boolean },
): Session | undefined {
  const urls = new Set(pages.map(({ url }) => url));
  const forTask = sessions.filter((session) => isForTask(session, task));
  const sharing = forTask.find((session) => session.pages.some(({ url }) => urls.has(url)));
  return sharing ?? (needsTitle ? undefined : forTask[0]);
}

// By the task it was saved for, never by name: a focus is named after the one group it left open.
function isForTask({ task, focus }: Session, wanted: string): boolean {
  return !focus && isSameTask(task, wanted);
}

/** One of each page, in the order first seen. */
export function uniquePages(pages: readonly SessionPage[]): SessionPage[] {
  const byUrl = new Map<string, SessionPage>();
  for (const page of pages) if (!byUrl.has(page.url)) byUrl.set(page.url, page);
  return [...byUrl.values()];
}

/** The sessions that can be read, those that can't, and each session's pages that can't. */
type StoredSessions = {
  sessions: Session[];
  unreadable: unknown[];
  badPages: Map<string, unknown[]>;
};

async function readStored(store: SharedValue): Promise<StoredSessions> {
  const stored = await store.get();
  if (stored === undefined) return { sessions: [], unreadable: [], badPages: new Map() };
  if (!Array.isArray(stored)) throw new Error(DAMAGED);
  const sessions: Session[] = [];
  const unreadable: unknown[] = [];
  const badPages = new Map<string, unknown[]>();
  for (const value of stored as unknown[]) {
    const session = parseSession(value);
    if (!session) {
      unreadable.push(value);
      continue;
    }
    sessions.push(session);
    const pages = isRecord(value) && Array.isArray(value.pages) ? (value.pages as unknown[]) : [];
    const bad = pages.filter((page) => !parsePage(page));
    if (bad.length > 0) badPages.set(session.id, bad);
  }
  return { sessions, unreadable, badPages };
}

// A damaged page is left out on its own, so it can't cost the user the whole session.
function parseSession(value: unknown): Session | undefined {
  if (!isRecord(value)) return undefined;
  const { id, name, summary, createdAt, pages, focus } = value;
  const { task, cardId, savedAt, summaryTriesLeft, needsTitle } = value;
  if (typeof id !== 'string' || typeof name !== 'string' || !Number.isFinite(createdAt)) {
    return undefined;
  }
  if (!Array.isArray(pages)) return undefined;
  return {
    id,
    name,
    summary: typeof summary === 'string' ? summary : '',
    createdAt: Number(createdAt),
    pages: uniquePages((pages as unknown[]).flatMap((page) => parsePage(page) ?? [])),
    ...(isRecord(focus) &&
      Number.isFinite(focus.startedAt) && { focus: { startedAt: Number(focus.startedAt) } }),
    ...(typeof task === 'string' && task.trim() !== '' && { task }),
    ...(typeof cardId === 'string' && { cardId }),
    ...(Number.isFinite(savedAt) && { savedAt: Number(savedAt) }),
    ...(Number.isInteger(summaryTriesLeft) &&
      Number(summaryTriesLeft) > 0 && { summaryTriesLeft: Number(summaryTriesLeft) }),
    ...(needsTitle === true && { needsTitle }),
  };
}

function parsePage(value: unknown): SessionPage | undefined {
  if (!isRecord(value)) return undefined;
  const { url, title, place, group, starred } = value;
  if (typeof url !== 'string' || !URL.canParse(url) || typeof title !== 'string') return undefined;
  return {
    url,
    title,
    ...(isRecord(place) &&
      Number.isInteger(place.window) &&
      Number.isInteger(place.index) && {
        place: { window: Number(place.window), index: Number(place.index) },
      }),
    ...(isRecord(group) &&
      typeof group.title === 'string' &&
      typeof group.color === 'string' && { group: { title: group.title, color: group.color } }),
    ...(starred === true && { starred }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
