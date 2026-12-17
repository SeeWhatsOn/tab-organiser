import { useRef, useState } from 'react';
import { tabCount } from '../messages/tab-count';
import { type TabCleanup } from './use-tab-cleanup';
import './close-all.css';

/** What the user is asked to confirm. The tabs are kept, so one suggested later isn't included. */
type Question = { action: 'park' | 'close'; ids: number[] };

/** Parks or closes every suggested tab after a confirm step, and undoes the last close. */
export function CloseAllPanel({
  tabIds,
  parkableIds,
  isParking,
  canCloseAll = true,
  onPark,
  cleanup,
}: {
  tabIds: number[];
  /** Those of the suggested tabs that can be parked. */
  parkableIds: number[];
  isParking: boolean;
  /** Whether to offer closing too, not only parking. */
  canCloseAll?: boolean;
  onPark(tabIds: number[]): void;
  cleanup: TabCleanup;
}) {
  const [question, setQuestion] = useState<Question>();
  const message = useRef<HTMLParagraphElement>(null);
  const { undoCount, status } = cleanup;
  const isBusy = cleanup.isBusy || isParking;

  function ask(action: Question['action'], ids: number[]) {
    if (!isBusy) setQuestion({ action, ids });
  }

  function confirm({ action, ids }: Question) {
    setQuestion(undefined);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    message.current?.focus();
    if (action === 'park') onPark(ids);
    else cleanup.close(ids);
  }

  function cancel() {
    setQuestion(undefined);
    message.current?.focus();
  }

  function undo() {
    cleanup.undo();
    message.current?.focus();
  }

  return (
    <div className="close-all">
      <p role="status" ref={message} tabIndex={-1}>
        {question ? describeQuestion(question, tabIds.length) : status}
      </p>
      {question ? (
        <>
          {/* Ignores the second half of a double click on the button that was here before. */}
          <button onClick={({ detail }) => detail < 2 && confirm(question)}>
            Yes, {question.action} {tabCount(question.ids.length)}
          </button>
          <button ref={focusOnce} onClick={cancel}>
            Cancel
          </button>
        </>
      ) : (
        <>
          {parkableIds.length > 0 && (
            <button
              className="main-action"
              aria-disabled={isBusy}
              onClick={() => ask('park', parkableIds)}
            >
              Park all suggested
            </button>
          )}
          {canCloseAll && tabIds.length > 0 && (
            <button aria-disabled={isBusy} onClick={() => ask('close', tabIds)}>
              Close all suggested
            </button>
          )}
          {undoCount > 0 && (
            <button aria-disabled={isBusy} onClick={undo}>
              Undo close ({tabCount(undoCount)})
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Focuses a button when it appears, so pressing Enter twice changes nothing. */
function focusOnce(button: HTMLButtonElement | null) {
  button?.focus();
}

function describeQuestion({ action, ids }: Question, suggested: number): string {
  if (action === 'close') return `Close ${tabCount(ids.length)}? You can undo this.`;
  const left = suggested - ids.length;
  const kept = left > 0 ? ` ${tabCount(left)} can't be parked.` : '';
  return `Park ${tabCount(ids.length)}? You can restore them from Parked tabs.${kept}`;
}
