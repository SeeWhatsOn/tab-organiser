import type { ParkedTab } from '../park-list/park-list';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import type { LoggedRun } from './activity-log';
import { activityLog } from './chrome-autopilot-store';
import { formatWhen } from './format-when';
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
                <span>{run.pages.length > 0 && `Parked ${tabCount(run.pages.length)}`}</span>
                {left.size > 0 && (
                  <button
                    aria-label={`Undo the run at ${when}`}
                    aria-disabled={isBusy}
                    onClick={() => onUndo(run)}
                  >
                    Undo ({left.size})
                  </button>
                )}
              </div>
              {run.problem && <p>Problem: {run.problem}</p>}
              {run.pages.length > 0 && (
                <details>
                  <summary>Show tabs</summary>
                  <ul>
                    {run.pages.map(({ url, title }) => (
                      <li key={url} title={url}>
                        {title || url}
                        {!left.has(url) && ' (not parked any more)'}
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
