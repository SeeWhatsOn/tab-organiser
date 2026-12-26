import type { TabsSummary } from '@tab-organiser/suggestions';
import type { Session, SessionList } from '../../sessions/session-list';

/** How many sessions one run writes a summary for, so a run can't go on for long. */
const MAX_PER_RUN = 5;

/**
 * Writes the summaries of sessions that were saved without one. A failed one is tried again in later
 * runs, a few times at most. `summarize` returns nothing if none of the pages may be sent.
 */
export async function summarizeDueSessions(
  sessions: SessionList,
  summarize: (session: Session) => Promise<TabsSummary | undefined | void>,
  isAllowed: () => Promise<boolean>,
): Promise<void> {
  const due = (await sessions.list()).filter(({ summaryTriesLeft }) => summaryTriesLeft);
  for (const session of due.slice(0, MAX_PER_RUN)) {
    if (!(await isAllowed())) return;
    const edit = (change: (current: Session) => Session) =>
      sessions.change((all) =>
        all.map((each) =>
          // Saved again since, so it is due again with more pages.
          each.id === session.id && each.savedAt === session.savedAt ? change(each) : each,
        ),
      );
    // Counted before asking, so one that crashes the worker isn't asked about for ever.
    await edit(withOneTryLess);
    const result = await summarize(session).catch(() => 'failed' as const);
    if (result === 'failed') continue;
    await edit((current) => {
      const { summaryTriesLeft: _, needsTitle, ...rest } = current;
      return {
        ...rest,
        ...(result && { summary: result.summary }),
        ...(result && needsTitle && { name: result.title }),
      };
    });
  }
}

function withOneTryLess({ summaryTriesLeft = 0, ...rest }: Session): Session {
  return summaryTriesLeft > 1 ? { ...rest, summaryTriesLeft: summaryTriesLeft - 1 } : rest;
}
