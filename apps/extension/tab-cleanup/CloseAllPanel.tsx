import { useRef, useState } from 'react';
import { tabCount, type TabCleanup } from './use-tab-cleanup';
import './close-all.css';

/** Closes every suggested tab after a confirm step, and undoes the last close. */
export function CloseAllPanel({ tabIds, cleanup }: { tabIds: number[]; cleanup: TabCleanup }) {
  // The tabs the question is about. Kept, so a suggestion that appears later isn't closed too.
  const [idsToConfirm, setIdsToConfirm] = useState<number[]>();
  const message = useRef<HTMLParagraphElement>(null);
  const { undoCount, isBusy, status } = cleanup;

  function confirmClose(ids: number[]) {
    setIdsToConfirm(undefined);
    cleanup.close(ids);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    message.current?.focus();
  }

  function undo() {
    cleanup.undo();
    message.current?.focus();
  }

  return (
    <div className="close-all">
      <p role="status" ref={message} tabIndex={-1}>
        {idsToConfirm ? `Close ${tabCount(idsToConfirm.length)}? You can undo this.` : status}
      </p>
      {idsToConfirm && (
        <button onClick={() => confirmClose(idsToConfirm)}>
          Yes, close {tabCount(idsToConfirm.length)}
        </button>
      )}
      {(idsToConfirm || tabIds.length > 0) && (
        // One button for both, so focus lands on Cancel and a double click can't close anything.
        <button
          aria-disabled={isBusy}
          onClick={() => !isBusy && setIdsToConfirm(idsToConfirm ? undefined : tabIds)}
        >
          {idsToConfirm ? 'Cancel' : 'Close all suggested'}
        </button>
      )}
      {undoCount > 0 && !idsToConfirm && (
        <button aria-disabled={isBusy} onClick={undo}>
          Undo close ({tabCount(undoCount)})
        </button>
      )}
    </div>
  );
}
