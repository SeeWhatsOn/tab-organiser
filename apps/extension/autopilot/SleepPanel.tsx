import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import { sleepSettings } from './chrome-autopilot-store';
import { describeIdleTime } from './describe-idle-time';
import { findIdleTabs, sleepOpenTabs } from './sleep-open-tabs';
import type { SleepResult } from './sleep-tabs';

type IdleTabs = { ids: number[]; idleMinutes: number };

/** Puts idle tabs to sleep from the popup, with Autopilot on or off. */
export function SleepPanel({
  tabs,
  onTabsChanged,
  showError,
  showNotice,
}: {
  /** The open tabs the popup shows. A new list means the idle tabs are looked up again. */
  tabs: readonly unknown[];
  onTabsChanged(): void;
  showError: ShowError;
  showNotice(message: string): void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [idle, setIdle] = useState<IdleTabs>();
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const reload = useCallback(() => {
    readIdleTabs()
      .then((found) => {
        setIdle(found);
        setProblem(undefined);
      })
      .catch((e: unknown) => {
        setIdle(undefined);
        setProblem(errorMessage(e));
      });
  }, []);
  useEffect(reload, [reload, tabs]);

  function sleep(ids: number[]) {
    if (isBusy) return;
    setIsBusy(true);
    showError();
    showNotice('');
    sleepOpenTabs(ids, Date.now())
      .then((result) => showNotice(describeSleep(result)))
      .catch((e: unknown) => showError(`Could not put tabs to sleep: ${errorMessage(e)}`))
      .finally(() => {
        setIsBusy(false);
        onTabsChanged();
      });
    // The clicked button may be about to disappear, so give keyboard focus a place to go.
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section className="autopilot" aria-labelledby="sleep-heading">
      <h2 id="sleep-heading" ref={heading} tabIndex={-1}>
        Sleep idle tabs
      </h2>
      {problem && <p>Tabs can’t be put to sleep yet. {problem}</p>}
      {idle?.ids.length === 0 && (
        <p>
          No tabs to put to sleep. Tabs count as idle after {describeIdleTime(idle.idleMinutes)}.
        </p>
      )}
      {idle && idle.ids.length > 0 && (
        <>
          <p id="sleep-help">
            Frees memory used by tabs idle for {describeIdleTime(idle.idleMinutes)} or more. They
            stay in the tab bar and load again when you click them, so text you typed but didn’t
            send can be lost.
          </p>
          <button
            aria-describedby="sleep-help"
            aria-disabled={isBusy}
            onClick={() => sleep(idle.ids)}
          >
            Put {tabCount(idle.ids.length)} to sleep
          </button>
        </>
      )}
    </section>
  );
}

async function readIdleTabs(): Promise<IdleTabs> {
  const { idleMinutes } = await sleepSettings.load();
  return { ids: (await findIdleTabs(Date.now())).map(({ id }) => id), idleMinutes };
}

function describeSleep({ slept, leftAwake }: SleepResult): string {
  return [
    slept.length > 0 && `Put ${tabCount(slept.length)} to sleep. Click a tab to wake it.`,
    leftAwake > 0 && `Left ${tabCount(leftAwake)} awake, because of a change.`,
  ]
    .filter(Boolean)
    .join(' ');
}
