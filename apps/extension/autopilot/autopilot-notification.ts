const ID = 'autopilot-started';

/**
 * Says what Autopilot does next, and that unsent text can be lost. A system notification, because
 * someone may never open the popup. It can show on a lock screen, so it never names a page.
 */
export async function showAutopilotStarted(): Promise<void> {
  await browser.notifications.create(ID, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    silent: true,
    requireInteraction: true,
    title: 'Autopilot is tidying your tabs',
    message:
      'It groups tabs, puts idle ones to sleep, and saves groups you stop using. Text you haven’t sent can be lost, so protect sites where you write.',
    buttons: [{ title: 'Protect a site' }, { title: 'Got it' }],
  });
}

/** Opens the settings when the user clicks the notification. Call as the service worker starts. */
export function watchAutopilotNotification(): void {
  browser.notifications.onClicked.addListener((id) => {
    if (id === ID) openSettings();
  });
  browser.notifications.onButtonClicked.addListener((id, buttonIndex) => {
    if (id !== ID) return;
    if (buttonIndex === 0) openSettings();
    void browser.notifications.clear(ID);
  });
}

function openSettings(): void {
  browser.runtime
    .openOptionsPage()
    .catch((e: unknown) => console.error('Opening settings failed:', e));
}
