import { useRef, useState } from 'react';
import type { ShowError } from '../../messages/show-error';
import { previewRun, type RunPreview } from '../autopilot-tabs';
import { firstRunAt, isPaused } from '../autopilot-state';
import { AutopilotStepsFields } from './AutopilotStepsFields';
import { autopilotState, autopilotStores } from '../chrome-autopilot-store';
import { describeRun } from '../describe-run';
import { formatWhen } from '../../messages/format-when';
import { chooseDefaultSteps, turnOnAutopilot } from '../start/turn-on';
import { useAutopilot } from '../use-autopilot';
import '../autopilot.css';

const MINUTE_CHOICES = [15, 30, 60, 120, 240, 480, 1440];

/** Turns Autopilot on, after explaining what it will do, and sets how often it runs. */
export function AutopilotSettings({ showError }: { showError: ShowError }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { view, isBusy, run } = useAutopilot(showError);
  /** What the first run would do. Set while the user decides. */
  const [toConfirm, setToConfirm] = useState<RunPreview>();
  if (!view) return null;
  const { state, now } = view;
  const [focus] = view.focusSets;

  const explain = () =>
    run(async () => {
      // Autopilot is off, so this changes nothing yet. It lets the user see the steps first.
      await chooseDefaultSteps(autopilotStores);
      setToConfirm(await previewRun(firstRunAt(state.everyMinutes, Date.now())));
    }, 'Autopilot can’t be turned on yet');

  function turn(isOn: boolean) {
    run(async () => {
      await (isOn ? turnOnAutopilot(autopilotStores, Date.now()) : autopilotState.turnOff());
      setToConfirm(undefined);
    }, 'Could not change Autopilot');
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus();
  }

  function cancel() {
    setToConfirm(undefined);
    heading.current?.focus();
  }

  // A valid saved value may not be one of the choices, so add it rather than show the wrong one.
  const choices = [...new Set([...MINUTE_CHOICES, state.everyMinutes])].toSorted((a, b) => a - b);

  return (
    <section className="autopilot" aria-labelledby="autopilot-settings-heading">
      <h2 id="autopilot-settings-heading" ref={heading} tabIndex={-1}>
        Autopilot
      </h2>
      <p>
        {!state.isOn && 'Off. Nothing happens to your tabs unless you click.'}
        {state.isOn && isPaused(state, now) && 'On, but paused. Turn it back on in the popup.'}
        {state.isOn && !isPaused(state, now) && 'On.'}
        {state.isOn && focus && ` Waiting until you end your focus on ${focus.name}.`}
        {state.isOn &&
          !isPaused(state, now) &&
          !focus &&
          state.nextRunAt !== undefined &&
          ` Next run: ${formatWhen(state.nextRunAt, now)}.`}
      </p>
      <label>
        Run every{' '}
        <select
          value={state.everyMinutes}
          onChange={(event) => {
            const minutes = Number(event.target.value);
            setToConfirm(undefined);
            run(
              () => autopilotState.setEveryMinutes(minutes, Date.now()),
              'Could not change how often Autopilot runs',
            );
          }}
        >
          {choices.map((minutes) => (
            <option key={minutes} value={minutes}>
              {describeMinutes(minutes)}
            </option>
          ))}
        </select>
      </label>
      <AutopilotStepsFields showError={showError} onChange={() => setToConfirm(undefined)} />
      {state.isOn && (
        <button aria-disabled={isBusy} onClick={() => turn(false)}>
          Turn off Autopilot
        </button>
      )}
      {!state.isOn && !toConfirm && (
        <button aria-disabled={isBusy} onClick={explain}>
          Turn on Autopilot…
        </button>
      )}
      {!state.isOn && toConfirm && (
        <div role="alert">
          <p ref={focusOnce} tabIndex={-1}>
            <strong>
              With the tabs you have now, a full run would {describeRun(toConfirm)}, if you don’t
              use them before then.
            </strong>
          </p>
          <TabTitles
            summary="Show which groups it would save and close"
            titles={(toConfirm.toSave ?? []).map(({ name }) => name)}
          />
          <TabTitles summary="Show which tabs it would park" titles={toConfirm.toPark ?? []} />
          <TabTitles
            summary="Show which tabs it would put to sleep"
            titles={toConfirm.toSleep ?? []}
          />
          <ul>
            <li>
              The first time you turn it on, the first run only groups tabs, and tells you what
              comes next. It starts in {describeMinutes(firstRunAt(state.everyMinutes, 0) / 60_000)}
              , then runs every {describeMinutes(state.everyMinutes)}. Choose its steps above.
            </li>
            {toConfirm.toSave && (
              <li>
                A group is saved as a session before it closes, and sessions are never deleted by
                themselves.
              </li>
            )}
            {toConfirm.toPark && (
              <li>
                Parking saves a tab to your parked list, then closes it. Parked tabs are deleted
                after the time set below, unless you star them.
              </li>
            )}
            {toConfirm.toSleep && (
              <li>Sleeping tabs stay in the tab bar and load again when you click them.</li>
            )}
            <li>
              It leaves alone the tab in view in each window, and pinned, playing, incognito and
              protected tabs. It never closes a tab used in the last 10 minutes.
            </li>
            <li>
              Text typed into a page but not sent can be lost when its tab closes or goes to sleep,
              so protect sites where you write.
            </li>
            <li>You can pause it in the popup, and undo each run on the Tab Overdrive page.</li>
          </ul>
          <button aria-disabled={isBusy} onClick={() => turn(true)}>
            Turn on
          </button>{' '}
          <button onClick={cancel}>Cancel</button>
        </div>
      )}
    </section>
  );
}

/** Focuses the explanation when it appears, because the button that opened it is gone. */
function focusOnce(element: HTMLElement | null) {
  element?.focus();
}

function TabTitles({ summary, titles }: { summary: string; titles: string[] }) {
  if (titles.length === 0) return null;
  return (
    <details>
      <summary>{summary}</summary>
      <ul>
        {titles.map((title, index) => (
          // Titles can repeat, and this list never changes order.
          // eslint-disable-next-line react/no-array-index-key
          <li key={index}>{title}</li>
        ))}
      </ul>
    </details>
  );
}

function describeMinutes(minutes: number): string {
  if (minutes % 60 !== 0) return `${minutes} minutes`;
  const hours = minutes / 60;
  return hours === 1 ? '1 hour' : `${hours} hours`;
}
