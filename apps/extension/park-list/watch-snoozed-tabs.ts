import { errorMessage } from '../read-later/error-message';
import { onParkListChange, parkList } from './chrome-park-list';
import { restoreParkedTabs } from './park-open-tabs';
import { nextReopenAt, reopenSnoozedTabs, type ReopenApi } from './reopen-snoozed-tabs';

const ALARM = 'reopenSnoozedTabs';
const RETRY_MINUTES = 5;

const chromeReopenApi: ReopenApi = {
  findWindow,
  async readOpenPages() {
    const tabs = (await browser.tabs.query({})).filter(({ incognito }) => !incognito);
    return tabs.map(({ id, url, pendingUrl }) => ({ id, url: pendingUrl || url }));
  },
  restore: restoreParkedTabs,
};

/**
 * Opens snoozed tabs when their time comes. Pausing Autopilot doesn't stop it, because the user
 * asked for each one. Call as the service worker starts.
 */
export function watchSnoozedTabs(): void {
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === ALARM) update();
  });
  onParkListChange(update);
  // With no window open, tabs that are due wait for one.
  browser.windows.onCreated.addListener(update);
  // Waking for these sets the alarm again, as Chrome can drop it on a restart or an update.
  browser.runtime.onStartup.addListener(update);
  browser.runtime.onInstalled.addListener(update);
  update();
}

let lastUpdate: Promise<void> = Promise.resolve();

/** Safe to call at any time. One at a time, so an older list can't set the alarm last. */
function update(): void {
  lastUpdate = lastUpdate
    .then(step)
    .catch(async (e: unknown) => {
      report(e);
      // The alarm only fires once, so without this nothing would try again.
      await browser.alarms.create(ALARM, { delayInMinutes: RETRY_MINUTES });
    })
    .catch(report);
}

function report(e: unknown): void {
  console.error(`Snoozed tabs: ${errorMessage(e)}`);
}

async function step(): Promise<void> {
  const now = Date.now();
  await reopenSnoozedTabs(parkList, chromeReopenApi, now);
  const next = nextReopenAt(await parkList.list([]), now);
  if (next === undefined) await browser.alarms.clear(ALARM);
  else await browser.alarms.create(ALARM, { when: next });
}

/** The normal window the user is in, or any other. Never an incognito one. */
async function findWindow(): Promise<number | undefined> {
  const windows = (await browser.windows.getAll({ windowTypes: ['normal'] })).filter(
    ({ incognito }) => !incognito,
  );
  if (windows.length === 0) return undefined;
  // Fails when the last window in use has gone. Any window will do then.
  const last = await browser.windows
    .getLastFocused({ windowTypes: ['normal'] })
    .catch(() => undefined);
  return (windows.find(({ id }) => id === last?.id) ?? windows[0])?.id;
}
