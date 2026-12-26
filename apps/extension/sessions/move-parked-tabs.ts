import type { ParkedTab, ParkList } from '../park-list/park-list';
import type { SavedValue } from '../saved-values/saved-value';
import { uniquePages, type Session, type SessionList, type SessionPage } from './session-list';

/**
 * Moves parked tabs into sessions, once: one session for each focus, and one for each task. Tabs
 * without a task, and snoozed or still-closing tabs outside a focus, stay parked. Safe to run again: a session
 * is found again by an id made from its focus or task, and `moved` stops later runs from taking
 * new parks. Changes nothing if the parked tabs are damaged.
 */
export async function moveParkedTabs(
  parkList: ParkList,
  sessions: SessionList,
  moved: SavedValue,
): Promise<void> {
  if ((await moved.get()) === true) return;
  let parked: ParkedTab[] = [];
  await parkList.change((tabs) => {
    parked = tabs;
    return tabs;
  });
  const { made, movedTabs } = planMove(parked);

  // Sessions first, so stopping half way can lose nothing. Running again only adds what's missing.
  if (made.length > 0) await sessions.change((current) => mergeSessions(current, made));
  if (movedTabs.length > 0) {
    await parkList.change((tabs) =>
      tabs.filter(
        (tab) =>
          !movedTabs.some(({ url, parkedAt }) => url === tab.url && parkedAt === tab.parkedAt),
      ),
    );
  }
  await moved.set(true);
}

/** The sessions to make, and the parked tabs that go into them. */
function planMove(parked: readonly ParkedTab[]): { made: Session[]; movedTabs: ParkedTab[] } {
  const made = new Map<string, Session>();
  const movedTabs: ParkedTab[] = [];
  for (const tab of parked) {
    // A snoozed tab opens again by itself from the parked list, and leaves it then. A focus always
    // moves, even a tab still closing, or nothing would show it and the focus could never end.
    if (!tab.focus && (tab.snoozedUntil !== undefined || tab.closingTabIds)) continue;
    const from = tab.focus
      ? {
          id: `moved-focus:${tab.focus.startedAt}`,
          name: tab.focus.name,
          focus: { startedAt: tab.focus.startedAt },
        }
      : // The id keeps its old name, so a run that was cut off still finds its sessions.
        tab.task && { id: `moved-topic:${tab.task}`, name: tab.task, task: tab.task };
    if (!from) continue;
    const earlier = made.get(from.id);
    made.set(from.id, {
      summary: '',
      ...from,
      createdAt: Math.min(earlier?.createdAt ?? Infinity, tab.focus?.startedAt ?? tab.parkedAt),
      pages: [...(earlier?.pages ?? []), pageOf(tab)],
    });
    movedTabs.push(tab);
  }
  return { made: [...made.values()], movedTabs };
}

function pageOf({ url, title, starred }: ParkedTab): SessionPage {
  return { url, title, ...(starred && { starred }) };
}

/** Adds the new sessions, or adds their pages to the same session saved by an earlier run. */
function mergeSessions(current: Session[], made: Session[]): Session[] {
  const byId = new Map(current.map((session) => [session.id, session]));
  for (const session of made) {
    const earlier = byId.get(session.id);
    byId.set(
      session.id,
      earlier ? { ...earlier, pages: uniquePages([...earlier.pages, ...session.pages]) } : session,
    );
  }
  return [...byId.values()];
}
