import { useEffect, useRef, useState } from 'react';
import { formatWhen } from '../messages/format-when';
import { describeRestore, describeUnparked, type Parking } from '../park-list/use-park-list';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { toOpenTab } from '../open-tabs/read-open-tabs';
import { tabCount } from '../messages/tab-count';
import { listFocusChoices, listFocusSets, pickTabsToSetAside } from './focus-sets';
import { useSessions } from '../sessions/use-sessions';
import { bringBackFocusSet, leaveFocusSetSaved, startFocus } from './focus-tabs';
import './focus-mode.css';

/** Starts a focus on one tab group by saving everything else as a session, and brings it back. */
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

  const sets = listFocusSets(useSessions(showError) ?? []);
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

  function cancel() {
    setIsConfirming(false);
    heading.current?.focus({ preventScroll: true });
  }

  function start(name: string) {
    act(async () => {
      const result = await startFocus(
        name,
        toPark.map(({ id }) => id),
      );
      const { closed } = result.counts;
      const outcome =
        closed > 0
          ? `Focusing on ${name}. Saved and closed ${tabCount(closed)}.`
          : 'The focus did not start.';
      return `${outcome} ${describeUnparked(result)}`.trim();
    }, 'Could not start the focus');
  }

  function bringBack(sessionId: string) {
    act(
      async () => describeRestore(await bringBackFocusSet(sessionId)),
      'Could not bring your tabs back',
    );
  }

  function leaveSaved(sessionId: string) {
    act(async () => {
      await leaveFocusSetSaved(sessionId);
      return 'Focus ended. The other tabs are saved in its session.';
    }, 'Could not end the focus');
  }

  return (
    <section className="focus-mode" aria-labelledby="focus-heading">
      <h2 id="focus-heading" ref={heading} tabIndex={-1}>
        Focus
      </h2>
      {sets.map(({ sessionId, name, startedAt, urls }) => (
        <div key={sessionId} role="group" aria-label={`Focus on ${name}`}>
          <p>
            Focusing on <strong>{name}</strong> since {formatWhen(startedAt, now)}.{' '}
            {tabCount(urls.length)} set aside.
          </p>
          <div className="focus-actions">
            <button aria-disabled={parking.isBusy} onClick={() => bringBack(sessionId)}>
              End focus and reopen {tabCount(urls.length)}
            </button>
            <button aria-disabled={parking.isBusy} onClick={() => leaveSaved(sessionId)}>
              End focus, keep them saved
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
            <button
              aria-disabled={parking.isBusy}
              onClick={() => !parking.isBusy && setIsConfirming(true)}
            >
              Start focus
            </button>
          )}
        </div>
      ) : (
        <p>Put tabs in a Chrome tab group to focus on them and set the rest aside.</p>
      )}
      {choice && protectedSites && toPark.length === 0 && <p>No other tabs to set aside.</p>}
      {choice && isConfirming && toPark.length > 0 && (
        <div role="alert">
          <p>
            Save {tabCount(toPark.length)}
            {windowCount > 1 && ` in ${windowCount} windows`} as a session and close them, keeping{' '}
            {choice.name}? Protected tabs and the tab in view in each window stay open.
          </p>
          <div className="focus-actions">
            <button
              aria-disabled={parking.isBusy}
              onClick={() => !parking.isBusy && start(choice.name)}
            >
              Save and close {tabCount(toPark.length)}
            </button>
            {/* Focused when it appears, so pressing Enter twice changes nothing. */}
            <button ref={focusOnce} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Focuses a button or field when it appears, because the button before it is gone. */
function focusOnce(element: HTMLElement | null) {
  element?.focus();
}
