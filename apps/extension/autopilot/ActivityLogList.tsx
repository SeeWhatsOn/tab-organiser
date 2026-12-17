import type { ParkedTab } from '../park-list/park-list';
import { tabCount } from '../messages/tab-count';
import type { ActionKind, LoggedRun } from './activity-log';
import { activityLog } from './chrome-autopilot-store';
import { formatWhen } from '../messages/format-when';
import { whatIsLeft } from './undo-run';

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
          const left = new Set(whatIsLeft(run, parkedTabs));
          const when = formatWhen(run.at, now);
          return (
            <li key={run.at}>
              <div className="autopilot-run">
                <strong>{when}</strong>
                <span>{describePages(run)}</span>
                {left.size > 0 && (
                  <button
                    aria-label={`Undo the parking at ${when}`}
                    aria-disabled={isBusy}
                    onClick={() => onUndo(run)}
                  >
                    Undo parking ({left.size})
                  </button>
                )}
              </div>
              {run.problem && <p>Problem: {run.problem}</p>}
              {run.pages.length > 0 && (
                <details>
                  <summary>Show tabs</summary>
                  <ul>
                    {run.pages.map(({ action, url, title }) => (
                      <li key={`${action} ${url}`} title={url}>
                        {title || url}
                        {action === 'sleep' && ' (put to sleep)'}
                        {action === 'park' && !left.has(url) && ' (not parked any more)'}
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

/** What a run did, with how to wake tabs, as sleeping has no undo button. */
function describePages({ pages }: LoggedRun): string {
  const count = (kind: ActionKind) => pages.filter(({ action }) => action === kind).length;
  return [
    count('park') > 0 && `Parked ${tabCount(count('park'))}.`,
    count('sleep') > 0 && `Put ${tabCount(count('sleep'))} to sleep. Click a tab to wake it.`,
  ]
    .filter(Boolean)
    .join(' ');
}
