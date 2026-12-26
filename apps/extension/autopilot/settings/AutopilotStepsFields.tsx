import { useEffect, useState } from 'react';
import { errorMessage } from '../../messages/error-message';
import type { ShowError } from '../../messages/show-error';
import { BackgroundSortFields } from './BackgroundSortFields';
import { autopilotStores, onAutopilotChange } from '../chrome-autopilot-store';
import { describeIdleTime } from '../sleep/describe-idle-time';
import { SaveTimeField } from './SaveTimeField';
import type { SleepSettings } from '../sleep/sleep-settings';
import type { StepSettings } from './step-settings';
import { changeSteps, readStepsToShow } from '../start/turn-on';

const IDLE_CHOICES = [30, 60, 120, 240, 480, 1440];

/** Turns each of Autopilot's steps on or off, and sets their times. */
export function AutopilotStepsFields({
  showError,
  onChange,
}: {
  showError: ShowError;
  /** Called before each change, as it makes anything shown about the next run out of date. */
  onChange(): void;
}) {
  const [steps, setSteps] = useState<StepSettings>();
  const [sleep, setSleep] = useState<SleepSettings>();

  useEffect(() => {
    function reload() {
      readStepsToShow(autopilotStores)
        .then((saved) => {
          setSteps(saved.steps);
          setSleep(saved.sleep);
        })
        .catch((e: unknown) => showError(`Could not read Autopilot’s steps: ${errorMessage(e)}`));
    }
    reload();
    return onAutopilotChange(reload);
  }, [showError]);

  function save(saving: Promise<void>) {
    onChange();
    showError();
    saving.catch((e: unknown) => showError(`Could not save Autopilot’s steps: ${errorMessage(e)}`));
  }
  const saveSteps = (change: Partial<StepSettings>) =>
    save(changeSteps(autopilotStores, { steps: change }));
  const saveSleep = (change: Partial<SleepSettings>) =>
    save(changeSteps(autopilotStores, { sleep: change }));

  if (!steps || !sleep) return null;
  // A valid saved value may not be one of the choices, so add it rather than show the wrong one.
  const idleChoices = [...new Set([...IDLE_CHOICES, sleep.idleMinutes])].toSorted((a, b) => a - b);

  return (
    <fieldset className="autopilot-steps">
      <legend>What Autopilot does</legend>

      <Step
        label="Group tabs by task"
        help="Puts tabs of the same task in a tab group. It never moves tabs out of groups you made."
        isOn={steps.group}
        onToggle={(group) => saveSteps({ group })}
      />
      <BackgroundSortFields
        isOn={steps.sortInBackground}
        onToggle={(sortInBackground) => saveSteps({ sortInBackground })}
        showError={showError}
      />

      <Step
        label="Put idle tabs to sleep"
        help="Frees memory. The tab stays in the tab bar and loads again when you click it, so text you typed but didn’t send can be lost."
        isOn={sleep.inAutopilot}
        onToggle={(inAutopilot) => saveSleep({ inAutopilot })}
      />
      <label>
        Tabs count as idle after{' '}
        <select
          value={sleep.idleMinutes}
          onChange={(event) => saveSleep({ idleMinutes: Number(event.target.value) })}
        >
          {idleChoices.map((minutes) => (
            <option key={minutes} value={minutes}>
              {describeIdleTime(minutes)}
            </option>
          ))}
        </select>
      </label>

      <Step
        label="Save and close groups I don’t use"
        help="Saves the whole group as a session first. Open it again under Saved on the Tab Overdrive page. A group with a protected tab, or the tab you’re on, stays open."
        isOn={steps.save}
        onToggle={(isOn) => saveSteps({ save: isOn })}
      />
      <SaveTimeField
        key={steps.saveAfterMinutes}
        minutes={steps.saveAfterMinutes}
        onSave={(saveAfterMinutes) => saveSteps({ saveAfterMinutes })}
      />

      <Step
        label="Park single tabs that are old or over budget"
        help="Saves the tab to your parked list, then closes it, even if its group is still in use."
        isOn={steps.park}
        onToggle={(park) => saveSteps({ park })}
      />
      <p className="autopilot-note">
        Protect sites where you write, under Protected sites above. Tabs on them never sleep or
        close.
      </p>
    </fieldset>
  );
}

function Step({
  label,
  help,
  isOn,
  onToggle,
}: {
  label: string;
  help: string;
  isOn: boolean;
  onToggle(isOn: boolean): void;
}) {
  return (
    <label>
      <input type="checkbox" checked={isOn} onChange={(event) => onToggle(event.target.checked)} />{' '}
      {label}
      <small className="autopilot-note">{help}</small>
    </label>
  );
}
