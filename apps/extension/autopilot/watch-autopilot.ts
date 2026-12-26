import { errorMessage } from '../messages/error-message';
import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { runOnOpenTabs, settleLog } from './autopilot-tabs';
import { nextAlarmAt } from './autopilot-state';
import { watchAutopilotNotification } from './start/autopilot-notification';
import {
  AUTOPILOT_KEY,
  autopilotIntro,
  autopilotState,
  autopilotStores,
} from './chrome-autopilot-store';
import { turnOnAutopilot } from './start/turn-on';

const ALARM = 'autopilot';
const RETRY_MINUTES = 30;

/** Chrome clears this when the browser closes, so it is missing on the first wake-up. */
const hasStarted = chromeSavedValue('session', 'autopilotStarted');

/** Runs Autopilot on its timer, and handles its shortcuts. Call as the service worker starts. */
export function watchAutopilot(): void {
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === ALARM) update();
  });
  browser.storage.local.onChanged.addListener((changes) => {
    if (AUTOPILOT_KEY in changes) update();
  });
  browser.commands.onCommand.addListener((command) => {
    handleShortcut(command, Date.now()).catch(report);
  });
  // Waking for these sets the alarm again, as Chrome can drop it on a restart or an update.
  browser.runtime.onStartup.addListener(update);
  browser.runtime.onInstalled.addListener(({ reason }) => {
    welcome(reason).catch(report).finally(update);
  });
  watchAutopilotNotification();
  update();
}

/** Autopilot is on for new users. People who had the extension before are asked once instead. */
async function welcome(reason: string): Promise<void> {
  if (reason === 'install') await turnOnAutopilot(autopilotStores, Date.now());
  if (reason === 'update') await autopilotIntro.offerOnce();
}

async function handleShortcut(command: string, now: number): Promise<void> {
  if (command === 'toggle-autopilot-pause') await autopilotState.togglePause(now);
  if (command === 'pause-autopilot-hour') await autopilotState.pause('hour', now);
  if (command === 'pause-autopilot-tomorrow') await autopilotState.pause('tomorrow', now);
}

/** Safe to call at any time, and more than once. The saved times decide if a run is due. */
function update(): void {
  step().catch(async (e: unknown) => {
    report(e);
    // The alarm only fires once, so without this nothing would try again.
    await browser.alarms.create(ALARM, { delayInMinutes: RETRY_MINUTES });
  });
}

async function step(): Promise<void> {
  const now = Date.now();
  const hasJustStarted = (await hasStarted.get()) !== true;
  const { state, isRunDue } = await autopilotState.advance(now, { hasJustStarted });
  if (hasJustStarted) await hasStarted.set(true);

  const alarmAt = nextAlarmAt(state);
  if (alarmAt === undefined) await browser.alarms.clear(ALARM);
  else await browser.alarms.create(ALARM, { when: alarmAt });

  await navigator.locks.request('autopilotRun', async () => {
    await settleLog();
    if (!isRunDue) return;
    await runOnOpenTabs(now);
    await settleLog();
  });
}

function report(e: unknown): void {
  console.error(`Autopilot: ${errorMessage(e)}`);
}
