import { useEffect, useRef, useState } from 'react';
import { bookmarkCopy } from '../read-later/chrome-bookmark-copy';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { tabCount } from '../messages/tab-count';
import { expireAfterDays, parkList } from './chrome-park-list';
import type { ParkExpiry } from './expire-after-days';
import { dayCount } from './use-park-list';
import './park-list.css';

const DAY_CHOICES = [7, 14, 30, 60, 90, 180, 365];

/** Settings for how long parked tabs are kept, and for copying tabs to bookmarks. */
export function ParkSettings({ showError }: { showError: ShowError }) {
  const [days, setDays] = useState<ParkExpiry>();
  const [isDamaged, setIsDamaged] = useState(false);
  const [isCopying, setIsCopying] = useState<boolean>();
  /** A shorter time that would delete tabs, waiting for the user to agree. */
  const [toConfirm, setToConfirm] = useState<{ days: number; count: number }>();
  const [status, setStatus] = useState('');
  const daysField = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const report = (e: unknown) =>
      showError(`Could not read your park settings: ${errorMessage(e)}`);
    expireAfterDays
      .load()
      .then(setDays)
      .catch((e: unknown) => {
        setIsDamaged(true);
        report(e);
      });
    bookmarkCopy.isOn().then(setIsCopying).catch(report);
  }, [showError]);

  function run(action: () => Promise<void>) {
    showError();
    setStatus('');
    setToConfirm(undefined);
    action().catch((e: unknown) =>
      showError(`Could not change your park settings: ${errorMessage(e)}`),
    );
  }

  async function saveDays(chosen: ParkExpiry) {
    await expireAfterDays.save(chosen);
    setDays(chosen);
    setStatus('Saved.');
  }

  function chooseDays(chosen: ParkExpiry) {
    run(async () => {
      if (chosen === 'never') return saveDays(chosen);
      const count = await parkList.countExpired(Date.now(), chosen);
      if (count > 0) setToConfirm({ days: chosen, count });
      else await saveDays(chosen);
    });
  }

  /** Closes the question. Its buttons disappear, so keyboard focus goes back to the setting. */
  function answer(shouldSave: boolean) {
    if (!toConfirm) return;
    daysField.current?.focus();
    if (shouldSave) run(() => saveDays(toConfirm.days));
    else setToConfirm(undefined);
  }

  function turnCopying(isOn: boolean) {
    run(async () => {
      await bookmarkCopy.turn(isOn);
      setIsCopying(isOn);
      setStatus('Saved.');
    });
  }

  // A valid saved value may not be one of the choices, so add it rather than show the wrong one.
  const choices = [
    ...new Set([...DAY_CHOICES, ...(typeof days === 'number' ? [days] : [])]),
  ].toSorted((a, b) => a - b);

  return (
    <section className="park-settings" aria-labelledby="park-settings-heading">
      <h2 id="park-settings-heading">Parked and saved tabs</h2>
      {(days !== undefined || isDamaged) && (
        <label>
          Delete parked tabs{' '}
          <select
            ref={daysField}
            value={toConfirm?.days ?? days ?? ''}
            aria-describedby="park-days-help"
            onChange={(event) => {
              const { value } = event.target;
              chooseDays(value === 'never' ? value : Number(value));
            }}
          >
            {days === undefined && (
              <option value="" disabled>
                Choose a time
              </option>
            )}
            <option value="never">Never</option>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                After {dayCount(choice)}
              </option>
            ))}
          </select>
        </label>
      )}
      <small id="park-days-help">
        Pick a time only if you want old links cleared out. Starred tabs, snoozed tabs, saved
        sessions and your Read later list are never deleted. This applies to tabs you have already
        parked too.
      </small>
      {toConfirm && (
        <div role="alert">
          <p>
            Not saved yet. You have {tabCount(toConfirm.count)} parked {dayCount(toConfirm.days)}{' '}
            ago or more. With this setting, they are deleted the next time you open Tab Overdrive.
          </p>
          <button onClick={() => answer(true)}>Save, and delete {tabCount(toConfirm.count)}</button>{' '}
          <button onClick={() => answer(false)}>Cancel</button>
        </div>
      )}
      {isCopying !== undefined && (
        <label>
          <input
            type="checkbox"
            checked={isCopying}
            aria-describedby="copy-help"
            onChange={(event) => turnCopying(event.target.checked)}
          />{' '}
          Also copy saved and parked tabs to bookmarks
        </label>
      )}
      <small id="copy-help">
        Copies go in the "Read later" bookmark folder. They stay there when you remove a tab from a
        list, or when a parked tab is deleted. Chrome may sync bookmarks to your other devices.
      </small>
      <p role="status">{status}</p>
    </section>
  );
}
