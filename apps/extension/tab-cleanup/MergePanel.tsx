import { useRef, useState } from 'react';
import { recheckMerge, type MergeSuggestion, type TabSnapshot } from '@tab-organiser/suggestions';
import type { AiSuggestions } from '../tab-groups/use-ai-suggestions';
import { tabCount } from '../messages/tab-count';
import { type TabCleanup } from './use-tab-cleanup';
import './merge-panel.css';

/**
 * The AI's suggested merges, showing which tab stays and which close. Hidden until the AI has
 * started. The result and the undo button are shown by `CloseAllPanel`.
 */
export function MergePanel({
  ai,
  retry,
  tabs,
  cleanup,
}: {
  ai: AiSuggestions;
  retry(): void;
  tabs: TabSnapshot[];
  cleanup: TabCleanup;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [rejected, setRejected] = useState<MergeSuggestion[]>([]);

  if (ai.state === 'waiting') return null;

  const merges = (ai.state === 'done' ? ai.suggestions.merges : [])
    .filter((merge) => !rejected.includes(merge))
    // Tabs closed on this page leave their merge. Once accepted, the whole merge goes.
    .flatMap((merge) => {
      const current = recheckMerge(merge, tabs);
      return current ? { merge, current } : [];
    });

  function accept(merge: MergeSuggestion) {
    if (cleanup.isBusy) return;
    cleanup.closeMerged(merge);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus();
  }

  function reject(merge: MergeSuggestion) {
    setRejected((current) => [...current, merge]);
    heading.current?.focus();
  }

  return (
    <section aria-labelledby="merge-heading">
      <h2 id="merge-heading" ref={heading} tabIndex={-1}>
        Suggested merges ({merges.length})
      </h2>
      <p role="status">
        {ai.state === 'working' && 'Looking for tabs on the same page…'}
        {ai.state === 'done' && merges.length === 0 && 'No merges to suggest.'}
      </p>
      {ai.state === 'failed' && (
        <div role="alert">
          <p>The AI could not suggest merges: {ai.message}</p>
          <button onClick={retry}>Try again</button>
        </div>
      )}
      <ul className="merge-list">
        {merges.map(({ merge, current }) => {
          const { keep, close, reason } = current;
          return (
            <li key={keep.tabId} className="merge">
              <h3>{keep.title}</h3>
              <p className="merge-reason">{reason}</p>
              <dl>
                <dt>Keep</dt>
                <dd>{keep.url}</dd>
                <dt>Close</dt>
                {close.map(({ tabId, url }) => (
                  <dd key={tabId}>{url}</dd>
                ))}
              </dl>
              <button
                aria-label={`Merge: keep one and close ${tabCount(close.length)}, ${keep.title}`}
                aria-disabled={cleanup.isBusy}
                onClick={() => accept(current)}
              >
                Keep one, close {tabCount(close.length)}
              </button>{' '}
              <button
                aria-label={`Reject merge: ${keep.title}`}
                aria-disabled={cleanup.isBusy}
                onClick={() => reject(merge)}
              >
                Reject
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
