import { useEffect, useRef } from 'react';

/** Calls back when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
export function useReplacedTabs(onReplaced: (oldId: number, newId: number) => void): void {
  // Always the latest callback, so listening doesn't stop and start on every render.
  const latest = useRef(onReplaced);
  useEffect(() => {
    latest.current = onReplaced;
  });
  useEffect(() => {
    const listener = (newId: number, oldId: number) => latest.current(oldId, newId);
    browser.tabs.onReplaced.addListener(listener);
    return () => browser.tabs.onReplaced.removeListener(listener);
  }, []);
}
