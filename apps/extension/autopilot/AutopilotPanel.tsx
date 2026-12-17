import { useEffect, useRef, useState } from 'react';
import { listFocusSets } from '../focus-mode/focus-sets';
import type { ShowError } from '../read-later/use-read-later';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import { ActivityLogList } from './ActivityLogList';
import { undoLoggedRun } from './autopilot-tabs';
import { isPaused } from './autopilot-state';
import { autopilotState } from './chrome-autopilot-store';
import { formatWhen } from './format-when';
import type { PauseChoice } from './pause-end';
import type { RunUndoCounts } from './undo-run';
import { useAutopilot } from './use-autopilot';
import './autopilot.css';

const PAUSE_CHOICES: { choice: PauseChoice; label: string }[] = [
  { choice: 'hour', label: '1 hour' },
  { choice: 'tomorrow', label: 'Until tomorrow, 8:00' },
  { choice: 'until-resumed', label: 'Until I turn it back on' },
];

/** Autopilot: what it does next, pausing it and, if `showLog`, what it did with undo. */
export function AutopilotPanel({
  showLog,
  onTabsChanged,
  onOpenSettings,
  showError,
  showNotice,
}: {
  showLog: boolean;
  onTabsChanged(): void;
  onOpenSettings(): void;
  showError: ShowError;
  showNotice(message: string): void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { view, preview, isBusy, run } = useAutopilot(showError);
  const shortcut = usePauseShortcut();

  if (!view) return null;
  const { state, runs, parkedTabs, now } = view;
  const [focus] = listFocusSets(parkedTabs);

  function act(action: () => Promise<string>, failure: string) {
    showNotice('');
    run(async () => showNotice(await action()), failure);
    // The clicked button may be about to disappear, so give keyboard focus a place to go.
    heading.current?.focus({ preventScroll: true });
  }

  const pause = (choice: PauseChoice) =>
    act(async () => {
      await autopilotState.pause(choice, Date.now());
      return 'Autopilot is paused.';
    }, 'Could not pause Autopilot');

  const resume = () =>
    act(async () => {
      await autopilotState.resume(Date.now());
      return 'Autopilot is back on.';
    }, 'Could not turn Autopilot back on');

  return (
    <section className="autopilot" aria-labelledby="autopilot-heading">
      <h2 id="autopilot-heading" ref={heading} tabIndex={-1}>
        Autopilot
      </h2>
      {!state.isOn && (
        <>
          <p>Off. It can park old tabs for you on a timer, and put idle ones to sleep.</p>
          <button onClick={onOpenSettings}>Set up Autopilot</button>
        </>
      )}
      {isPaused(state, now) && (
        <>
          <p>
            Paused until{' '}
            {typeof state.pausedUntil === 'number'
              ? formatWhen(state.pausedUntil, now)
              : 'you turn it back on'}
            .
          </p>
          <button aria-disabled={isBusy} onClick={resume}>
            Turn back on
          </button>
        </>
      )}
      {state.isOn && !isPaused(state, now) && (
        <>
          {focus ? (
            <p>On, but waiting until you end your focus on {focus.name}.</p>
          ) : (
            <p>
              On.{' '}
              {state.nextRunAt !== undefined && `Next run: ${formatWhen(state.nextRunAt, now)}. `}
              {preview}
            </p>
          )}
          <div className="autopilot-actions" role="group" aria-label="Pause Autopilot">
            <span>Pause:</span>
            {PAUSE_CHOICES.map(({ choice, label }) => (
              <button key={choice} aria-disabled={isBusy} onClick={() => pause(choice)}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {state.isOn && (
        <p className="autopilot-note">
          {shortcut ? `${shortcut} pauses it or turns it back on.` : 'No pause shortcut is set.'}{' '}
          Change shortcuts at chrome://extensions/shortcuts.
        </p>
      )}
      {showLog && (
        <ActivityLogList
          runs={runs}
          parkedTabs={parkedTabs}
          now={now}
          isBusy={isBusy}
          onUndo={(logged) =>
            act(async () => {
              const counts = await undoLoggedRun(logged);
              onTabsChanged();
              return describeUndo(counts);
            }, 'Could not undo the run')
          }
          onClear={(clear) =>
            act(async () => {
              await clear();
              return 'Cleared the log. Parked tabs are still under Parked tabs.';
            }, 'Could not clear the log')
          }
        />
      )}
    </section>
  );
}

/** The keys for pausing, as Chrome shows them. Empty if there are none. */
function usePauseShortcut(): string {
  const [shortcut, setShortcut] = useState('');
  useEffect(() => {
    browser.commands
      .getAll()
      .then((all) =>
        setShortcut(all.find(({ name }) => name === 'toggle-autopilot-pause')?.shortcut ?? ''),
      )
      // Only a hint is missing then, so it isn't worth an error message.
      .catch(() => undefined);
  }, []);
  return shortcut;
}

function describeUndo({ opened, failed, stillListed, gone }: RunUndoCounts): string {
  return [
    `Opened ${tabCount(opened)} in the background.`,
    gone > 0 && `${tabCount(gone)} had already been restored, removed or deleted.`,
    failed > 0 && `${tabCount(failed)} would not open, and stayed parked.`,
    stillListed > 0 && `${tabCount(stillListed)} could not be taken off the parked list.`,
  ]
    .filter(Boolean)
    .join(' ');
}
