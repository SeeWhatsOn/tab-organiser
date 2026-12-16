import { useEffect } from 'react';

/**
 * Calls `onTabsChanged` each time a page finishes loading, while `isOn`. Chrome gives a reopened
 * tab its title and address only then.
 */
export function useRefreshOnLoad(isOn: boolean, onTabsChanged: () => void): void {
  useEffect(() => {
    if (!isOn) return;
    function refresh(_tabId: number, change: Browser.tabs.OnUpdatedInfo) {
      if (change.status === 'complete') onTabsChanged();
    }
    browser.tabs.onUpdated.addListener(refresh);
    return () => browser.tabs.onUpdated.removeListener(refresh);
  }, [isOn, onTabsChanged]);
}
