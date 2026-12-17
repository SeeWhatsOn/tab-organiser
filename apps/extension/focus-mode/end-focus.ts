import type { OpenPage } from '../park-list/park-list';
import type { ReopenCounts } from '../sessions/reopen-session';
import type { SessionList } from '../sessions/session-list';
import { endFocusIn } from './focus-sets';

/** The Chrome calls that ending a focus needs, so tests can pass a fake. */
export type EndFocusApi = {
  readOpenPages(): Promise<OpenPage[]>;
  /** Stops Autopilot and nudges from acting on the tabs the moment they are back. */
  holdOff(): Promise<void>;
  /** Opens pages in the background of the window the user is in. */
  open(urls: string[]): Promise<ReopenCounts>;
};

/**
 * Ends a focus by opening its pages that aren't open already. If any won't open, the focus stays
 * on, so calling this again tries only those. The session stays saved either way.
 */
export async function endFocus(
  sessionId: string,
  sessions: SessionList,
  { readOpenPages, holdOff, open }: EndFocusApi,
): Promise<ReopenCounts> {
  const session = (await sessions.list()).find(({ id }) => id === sessionId);
  if (!session) return { opened: 0, failed: 0 };
  const openUrls = new Set((await readOpenPages()).map(({ url }) => url));
  const urls = session.pages.map(({ url }) => url).filter((url) => !openUrls.has(url));
  // The user asked for their tabs, so a setting that can't be saved doesn't stop this.
  await holdOff().catch(() => undefined);
  const counts = await open(urls);
  if (counts.failed === 0) await sessions.change((all) => endFocusIn(all, sessionId));
  return counts;
}
