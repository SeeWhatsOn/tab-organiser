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
};

/** What is needed to save a new session. */
export type NewSession = Pick<Session, 'name' | 'pages'> &
  Partial<Pick<Session, 'summary' | 'focus'>>;

/** The saved sessions. */
export type SessionList = {
  /** The newest first. Throws if what is saved is damaged. */
  list(): Promise<Session[]>;
  add(session: NewSession, now: number): Promise<Session>;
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
      (await readStored(store)).sessions.toSorted((a, b) => b.createdAt - a.createdAt),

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

    async rename(id, name) {
      const newName = name.trim();
      if (!newName) throw new Error('Give the session a name.');
      await change((sessions) =>
        sessions.map((session) => (session.id === id ? { ...session, name: newName } : session)),
      );
    },

    remove: (id) => change((sessions) => sessions.filter((session) => session.id !== id)),
  };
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
