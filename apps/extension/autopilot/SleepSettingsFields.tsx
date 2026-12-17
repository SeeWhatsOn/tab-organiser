import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { sleepSettings } from './chrome-autopilot-store';
import { describeIdleTime } from './describe-idle-time';
import type { SleepSettings } from './sleep-settings';

const MINUTE_CHOICES = [30, 60, 120, 240, 480, 1440];

/** Sets when a tab counts as idle, and lets Autopilot put idle tabs to sleep. */
export function SleepSettingsFields({
  showError,
  onChange,
}: {
  showError: ShowError;
  /** Called before each change, as it makes anything shown about the next run out of date. */
  onChange(): void;
}) {
  const [settings, setSettings] = useState<SleepSettings>();

  useEffect(() => {
    sleepSettings
      .loadForEditing()
      .then(setSettings)
      .catch((e: unknown) => showError(`Could not read your sleep settings: ${errorMessage(e)}`));
  }, [showError]);

  function save(change: Partial<SleepSettings>) {
    onChange();
    showError();
    sleepSettings
      .save(change)
      .then(() => setSettings((current) => current && { ...current, ...change }))
      .catch((e: unknown) => showError(`Could not save your sleep settings: ${errorMessage(e)}`));
  }

  if (!settings) return null;
  // A valid saved value may not be one of the choices, so add it rather than show the wrong one.
  const choices = [...new Set([...MINUTE_CHOICES, settings.idleMinutes])].toSorted((a, b) => a - b);

  return (
    <>
      <label>
        Tabs count as idle after{' '}
        <select
          value={settings.idleMinutes}
          aria-describedby="sleep-settings-help"
          onChange={(event) => save({ idleMinutes: Number(event.target.value) })}
        >
          {choices.map((minutes) => (
            <option key={minutes} value={minutes}>
              {describeIdleTime(minutes)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.inAutopilot}
          aria-describedby="sleep-settings-help"
          onChange={(event) => save({ inAutopilot: event.target.checked })}
        />{' '}
        Let Autopilot put idle tabs to sleep
      </label>
      <p id="sleep-settings-help" className="autopilot-note">
        Sleeping frees memory. The tab stays in the tab bar and loads again when you click it, so
        text you typed but didn’t send can be lost. Protect sites where you write. The Tab Overdrive
        page has a button that does this once, with Autopilot on or off.
      </p>
    </>
  );
}
