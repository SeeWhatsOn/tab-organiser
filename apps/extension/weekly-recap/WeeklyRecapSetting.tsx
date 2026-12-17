import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { weeklyRecap } from './chrome-weekly-recap';
import './weekly-recap.css';

/** Turns the weekly recap, and the counting behind it, on or off. */
export function WeeklyRecapSetting({ showError }: { showError: ShowError }) {
  const [isOn, setIsOn] = useState<boolean>();
  const [status, setStatus] = useState('');

  useEffect(() => {
    weeklyRecap
      .isOn()
      .then(setIsOn)
      .catch((e: unknown) =>
        showError(`Could not read your weekly recap setting: ${errorMessage(e)}`),
      );
  }, [showError]);

  function turn(next: boolean) {
    showError();
    setStatus('');
    weeklyRecap
      .turn(next, Date.now())
      .then(() => {
        setIsOn(next);
        setStatus(next ? 'Saved.' : 'Saved. The counts are deleted.');
      })
      .catch((e: unknown) =>
        showError(`Could not change your weekly recap setting: ${errorMessage(e)}`),
      );
  }

  if (isOn === undefined) return null;
  return (
    <section className="weekly-recap-setting" aria-labelledby="weekly-recap-setting-heading">
      <h2 id="weekly-recap-setting-heading">Weekly recap</h2>
      <label>
        <input
          type="checkbox"
          checked={isOn}
          aria-describedby="weekly-recap-help"
          onChange={(event) => turn(event.target.checked)}
        />{' '}
        Show a recap of last week on the Tab Overdrive page
      </label>
      <small id="weekly-recap-help">
        Counts the tabs you parked, restored and put to sleep, and the most you had open. Only the
        numbers are kept, on this computer. Turning this off stops the counting and deletes them.
      </small>
      <p role="status">{status}</p>
    </section>
  );
}
