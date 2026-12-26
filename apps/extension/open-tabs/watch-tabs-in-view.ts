import { errorMessage } from '../messages/error-message';
import { noteBrowserStarted, noteTabsInView } from './read-open-tabs';

/** Notes when the user leaves a tab. Call as the service worker starts. */
export function watchTabsInView(): void {
  browser.tabs.onActivated.addListener(note);
  browser.runtime.onStartup.addListener(() => {
    noteBrowserStarted().catch(report);
  });
  // Chrome may have stopped the service worker, so start from what is in view now.
  note();
}

function note(): void {
  noteTabsInView().catch(report);
}

function report(e: unknown): void {
  console.error(`Tabs in view: ${errorMessage(e)}`);
}
