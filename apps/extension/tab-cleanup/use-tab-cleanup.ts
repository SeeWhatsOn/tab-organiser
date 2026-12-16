import { useCallback, useEffect, useState } from 'react';
import type { MergeSuggestion } from '@tab-organiser/suggestions';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { closeTabs, countUndoableTabs, undoLastClose } from './close-and-reopen-tabs';
import { closeMergedTabs } from './close-merged-tabs';
import type { CloseCounts, UndoCounts } from './last-close';

/** Closing and undo, as the popup uses them. */
export type TabCleanup = {
  /** How many tabs undo would bring back. Zero when there is nothing to undo. */
  undoCount: number;
  isBusy: boolean;
  /** What the last action did, in words. Empty until something happens. */
  status: string;
  close(tabIds: number[]): void;
  /** Accepts a merge: closes its extra tabs if the one to keep is still there. */
  closeMerged(merge: MergeSuggestion): void;
  undo(): void;
};

/** Connects closing and undo to the popup. `onTabsChanged` runs after each action. */
export function useTabCleanup(onTabsChanged: () => void, showError: ShowError): TabCleanup {
  const [undoCount, setUndoCount] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [hasReopened, setHasReopened] = useState(false);

  const loadUndoCount = useCallback(() => {
    countUndoableTabs()
      .then(setUndoCount)
      .catch((e: unknown) => showError(`Could not check for closed tabs: ${errorMessage(e)}`));
  }, [showError]);

  useEffect(loadUndoCount, [loadUndoCount]);

  useEffect(() => {
    if (!hasReopened) return;
    // Chrome gives a reopened tab its title and address only once the page loads.
    function refresh(_tabId: number, change: Browser.tabs.OnUpdatedInfo) {
      if (change.status === 'complete') onTabsChanged();
    }
    browser.tabs.onUpdated.addListener(refresh);
    return () => browser.tabs.onUpdated.removeListener(refresh);
  }, [hasReopened, onTabsChanged]);

  function run(action: Promise<string>, failure: string) {
    setIsBusy(true);
    setStatus('');
    showError();
    action
      .then(setStatus)
      .catch((e: unknown) => showError(`${failure}: ${errorMessage(e)}`))
      .finally(() => {
        setIsBusy(false);
        onTabsChanged();
        loadUndoCount();
      });
  }

  function close(tabIds: number[]) {
    if (isBusy) return;
    run(closeTabs(tabIds).then(describeClose), 'Could not close tabs');
  }

  function closeMerged(merge: MergeSuggestion) {
    if (isBusy) return;
    const closing = closeMergedTabs(merge).then((counts) =>
      counts ? describeClose(counts) : 'Nothing was closed, because these tabs have changed.',
    );
    run(closing, 'Could not merge tabs');
  }

  function undo() {
    if (isBusy) return;
    setHasReopened(true);
    run(undoLastClose().then(describeUndo), 'Could not undo');
  }

  return { undoCount, isBusy, status, close, closeMerged, undo };
}

/** "1 tab" or "3 tabs". */
export function tabCount(count: number): string {
  return `${count} ${count === 1 ? 'tab' : 'tabs'}`;
}

function describeClose(counts: CloseCounts): string {
  return [
    `Closed ${tabCount(counts.closed)}.`,
    counts.protected > 0 && `Kept ${tabCount(counts.protected)} now protected.`,
    counts.waiting > 0 && `${tabCount(counts.waiting)} may be asking if you want to leave.`,
    counts.failed > 0 && `Could not close ${tabCount(counts.failed)}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

function describeUndo({ reopened, failed }: UndoCounts): string {
  const result = `Reopened ${tabCount(reopened)}.`;
  return failed > 0 ? `${result} Could not reopen ${tabCount(failed)}.` : result;
}
