import type { Session } from './session-list';

/**
 * The sessions that have every word of the search somewhere in their name, summary, or a page's
 * title or address. Case is ignored. An empty search keeps them all.
 */
export function searchSessions(sessions: readonly Session[], query: string): Session[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return sessions.filter((session) => {
    const text = [
      session.name,
      session.summary,
      ...session.pages.flatMap(({ title, url }) => [title, url]),
    ]
      .join('\n')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
