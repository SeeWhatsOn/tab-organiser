import type { ParkedTab } from '../../park-list/park-list';
import { tabCount } from '../../messages/tab-count';
import { keyOf, type ActionKind, type LoggedPage, type LoggedRun } from './activity-log';
import { activityLog } from '../chrome-autopilot-store';
import { formatWhen } from '../../messages/format-when';
import { leftToUndo } from './undo-run';

/** Every automatic action, the latest run first, with undo for each run. */
export function ActivityLogList({
  runs,
  parkedTabs,
  now,
  isBusy,
  onUndo,
  onClear,
}: {
  runs: LoggedRun[];
  parkedTabs: ParkedTab[];
  now: number;
  isBusy: boolean;
  onUndo(run: LoggedRun): void;
  onClear(clear: () => Promise<void>): void;
}) {
  if (runs.length === 0) return null;
  return (
    <details className="autopilot-log" open={runs[0]?.problem !== undefined}>
      <summary>What Autopilot did ({runs.length})</summary>
      <ul>
        {runs.map((run) => {
          const left = new Set(leftToUndo(run, parkedTabs).map(keyOf));
          const when = formatWhen(run.at, now);
          return (
            <li key={run.at}>
              <div className="autopilot-run">
                <strong>{when}</strong>
                <span>{describePages(run)}</span>
                {left.size > 0 && (
                  <button
                    aria-label={`Undo what Autopilot did at ${when}`}
                    aria-disabled={isBusy}
                    onClick={() => onUndo(run)}
                  >
                    Undo ({left.size})
                  </button>
                )}
              </div>
              {run.note && <p>{run.note}</p>}
              {run.problem && <p>Problem: {run.problem}</p>}
              {run.pages.length > 0 && (
                <details>
                  <summary>Show tabs</summary>
                  <ul>
                    {run.pages.map((page) => (
                      <li key={keyOf(page)} title={page.url}>
                        {page.title || page.url} ({describePage(page, left.has(keyOf(page)))})
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <button aria-disabled={isBusy} onClick={() => onClear(activityLog.clear)}>
        Clear this log
      </button>
    </details>
  );
}

function describePage({ action, group, isUndone }: LoggedPage, isLeft: boolean): string {
  switch (action) {
    case 'group':
      return isUndone ? `was grouped in ${group}, undone` : `grouped in ${group}`;
    case 'save':
      return isUndone ? `was saved in ${group}, opened again` : `saved in ${group}`;
    case 'park':
      return isLeft ? 'parked' : 'not parked any more';
    case 'sleep':
      return 'put to sleep';
  }
}

/** What a run did, with how to wake tabs, as sleeping has no undo button. */
function describePages({ pages }: LoggedRun): string {
  const count = (kind: ActionKind) => pages.filter(({ action }) => action === kind).length;
  const groupsOf = (kind: ActionKind) => [
    ...new Set(pages.flatMap(({ action, group }) => (action === kind ? (group ?? []) : []))),
  ];
  return [
    count('save') > 0 &&
      `Saved and closed ${groupsOf('save').join(', ')} (${tabCount(count('save'))}).`,
    count('group') > 0 && `Grouped ${tabCount(count('group'))} in ${groupsOf('group').join(', ')}.`,
    count('park') > 0 && `Parked ${tabCount(count('park'))}.`,
    count('sleep') > 0 && `Put ${tabCount(count('sleep'))} to sleep. Click a tab to wake it.`,
  ]
    .filter(Boolean)
    .join(' ');
}
