import { useEffect, useRef, useState } from 'react';
import { formatWhen } from '../autopilot/format-when';
import { describeRestore, describeUnparked, type Parking } from '../park-list/use-park-list';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { toOpenTab } from '../tab-budget/read-open-tabs';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import { listFocusChoices, listFocusSets, pickTabsToSetAside } from './focus-sets';
import { bringBackFocusSet, leaveFocusSetParked, startFocus } from './focus-tabs';
import './focus-mode.css';

/** Starts a focus on one tab group by parking everything else, and brings those tabs back. */
export function FocusPanel({
  tabs,
  protectedSites,
  parking,
  now,
  showError,
}: {
  tabs: Browser.tabs.Tab[];
  /** Undefined until read. Nothing can be parked without them. */
  protectedSites: string[] | undefined;
  parking: Parking;
  now: number;
  showError: ShowError;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [groups, setGroups] = useState<Browser.tabGroups.TabGroup[]>([]);
  const [chosenKey, setChosenKey] = useState<string>();
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (tabs.length === 0) return;
    browser.tabGroups
      .query({})
      .then(setGroups)
      .catch((e: unknown) => showError(`Could not read tab groups: ${errorMessage(e)}`));
  }, [tabs, showError]);

  const sets = listFocusSets(parking.parkedTabs ?? []);
  const choices = listFocusChoices(tabs, groups);
  const choice = choices.find(({ key }) => key === chosenKey) ?? choices[0];
  const toPark =
    choice && protectedSites
      ? pickTabsToSetAside(tabs.flatMap(toOpenTab), choice.tabIds, protectedSites)
      : [];
  const windowCount = new Set(toPark.map(({ windowId }) => windowId)).size;

  function act(action: () => Promise<string>, failure: string) {
    setIsConfirming(false);
    parking.run(action, failure);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus({ preventScroll: true });
  }

  function start(name: string) {
    act(async () => {
      const result = await startFocus(
        name,
        toPark.map(({ id }) => id),
      );
      const { parked } = result.counts;
      const outcome =
        parked > 0
          ? `Focusing on ${name}. Parked ${tabCount(parked)}.`
          : 'The focus did not start.';
      return `${outcome} ${describeUnparked(result)}`.trim();
    }, 'Could not start the focus');
  }

  function bringBack(startedAt: number) {
    act(
      async () => describeRestore(await bringBackFocusSet(startedAt)),
      'Could not bring your tabs back',
    );
  }

  function leaveParked(startedAt: number) {
    act(async () => {
      await leaveFocusSetParked(startedAt);
      return 'Focus ended. The other tabs are under Parked tabs.';
    }, 'Could not end the focus');
  }

  return (
    <section className="focus-mode" aria-labelledby="focus-heading">
      <h2 id="focus-heading" ref={heading} tabIndex={-1}>
        Focus
      </h2>
      {sets.map(({ name, startedAt, urls }) => (
        <div key={startedAt} role="group" aria-label={`Focus on ${name}`}>
          <p>
            Focusing on <strong>{name}</strong> since {formatWhen(startedAt, now)}.{' '}
            {tabCount(urls.length)} set aside.
          </p>
          <div className="focus-actions">
            <button aria-disabled={parking.isBusy} onClick={() => bringBack(startedAt)}>
              End focus and reopen {tabCount(urls.length)}
            </button>
            <button aria-disabled={parking.isBusy} onClick={() => leaveParked(startedAt)}>
              End focus, leave them parked
            </button>
          </div>
        </div>
      ))}
      {sets.length > 0 && (
        <p className="focus-note">
          Autopilot and the over-budget nudge wait until you end {sets.length > 1 ? 'each' : 'the'}{' '}
          focus.
        </p>
      )}

      {choice ? (
        <div className="focus-actions">
          <label>
            {sets.length > 0 ? 'Focus on something else: ' : 'Focus on '}
            <select
              value={choice.key}
              onChange={(event) => {
                setChosenKey(event.target.value);
                setIsConfirming(false);
              }}
            >
              {choices.map(({ key, name, tabIds }) => (
                <option key={key} value={key}>
                  {name} ({tabCount(tabIds.length)})
                </option>
              ))}
            </select>
          </label>
          {!isConfirming && toPark.length > 0 && (
            <button aria-disabled={parking.isBusy} onClick={() => setIsConfirming(true)}>
              Start focus
            </button>
          )}
        </div>
      ) : (
        <p>Put tabs in a Chrome tab group to focus on them and park the rest.</p>
      )}
      {choice && protectedSites && toPark.length === 0 && <p>No other tabs to park.</p>}
      {choice && isConfirming && toPark.length > 0 && (
        <div role="alert">
          <p>
            Park {tabCount(toPark.length)}
            {windowCount > 1 && ` in ${windowCount} windows`} and keep {choice.name}? Protected tabs
            and the tab in view in each window stay open.
          </p>
          <div className="focus-actions">
            <button
              aria-disabled={parking.isBusy}
              onClick={() => !parking.isBusy && start(choice.name)}
            >
              Park {tabCount(toPark.length)}
            </button>
            <button onClick={() => setIsConfirming(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
