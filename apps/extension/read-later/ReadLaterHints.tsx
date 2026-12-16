import { useRef, useState } from 'react';
import type { ReadLaterHint, TabSnapshot } from '@tab-organiser/suggestions';
import type { AiSuggestions } from '../tab-groups/use-ai-suggestions';
import type { ReadLater } from './use-read-later';
import './read-later.css';

/** Tabs the AI thinks are worth reading later. Saving one leaves its tab open. */
export function ReadLaterHints({
  ai,
  retry,
  tabs,
  readLater,
}: {
  ai: AiSuggestions;
  retry(): void;
  tabs: TabSnapshot[];
  readLater: ReadLater;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [rejected, setRejected] = useState<ReadLaterHint[]>([]);

  if (ai.state === 'waiting') return null;

  const openUrls = new Set(tabs.map(({ url }) => url));
  const savedUrls = new Set(readLater.items?.map(({ url }) => url));
  const hints = (ai.state === 'done' ? ai.suggestions.readLater : []).filter(
    (hint) => !rejected.includes(hint) && openUrls.has(hint.url) && !savedUrls.has(hint.url),
  );

  function save({ url, title }: ReadLaterHint) {
    readLater.save({ url, title });
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus();
  }

  function reject(hint: ReadLaterHint) {
    setRejected((current) => [...current, hint]);
    heading.current?.focus();
  }

  return (
    <section aria-labelledby="read-later-hints-heading">
      <h2 id="read-later-hints-heading" ref={heading} tabIndex={-1}>
        Suggested to read later ({hints.length})
      </h2>
      <p role="status">
        {ai.state === 'working' && 'Looking for things to read…'}
        {ai.state === 'done' && hints.length === 0 && 'Nothing to suggest.'}
      </p>
      {ai.state === 'failed' && (
        <div role="alert">
          <p>The AI could not suggest tabs to read later: {ai.message}</p>
          <button onClick={retry}>Try again</button>
        </div>
      )}
      <ul className="read-later-list">
        {hints.map((hint) => (
          <li key={hint.tabId} className="read-later-item">
            <div className="read-later-text">
              <div className="read-later-title">{hint.title}</div>
              <div className="read-later-reason">{hint.reason}</div>
            </div>
            <button aria-label={`Save for later: ${hint.title}`} onClick={() => save(hint)}>
              Save for later
            </button>
            <button aria-label={`Reject: ${hint.title}`} onClick={() => reject(hint)}>
              Reject
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
