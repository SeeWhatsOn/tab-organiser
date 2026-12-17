import { errorMessage } from '../read-later/error-message';
import { noteTabsInView } from './read-open-tabs';

/** Notes when the user leaves a tab. Call as the service worker starts. */
export function watchTabsInView(): void {
  browser.tabs.onActivated.addListener(note);
  // Chrome may have stopped the service worker, so start from what is in view now.
  note();
}

function note(): void {
  noteTabsInView().catch((e: unknown) => console.error(`Tabs in view: ${errorMessage(e)}`));
}
