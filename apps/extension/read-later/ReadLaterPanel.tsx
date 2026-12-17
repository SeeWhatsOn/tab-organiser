import { useRef } from 'react';
import { ExportMenu } from './ExportMenu';
import { SaveToBookmarksButton } from './SaveToBookmarksButton';
import type { ShowError } from '../messages/show-error';
import type { ReadLater } from './use-read-later';
import './read-later.css';

/** The saved list, with reopen and remove on each item, plus ways to export it. */
export function ReadLaterPanel({
  readLater,
  showError,
}: {
  readLater: ReadLater;
  showError: ShowError;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const items = readLater.items ?? [];

  function removeItem(url: string) {
    readLater.remove(url);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus();
  }

  return (
    <section aria-labelledby="read-later-heading">
      <h2 id="read-later-heading" ref={heading} tabIndex={-1}>
        Read later ({items.length})
      </h2>
      {readLater.items?.length === 0 && <p>Nothing saved yet.</p>}
      {items.length > 0 && (
        <>
          <SaveToBookmarksButton items={items} showError={showError} />
          <ExportMenu items={items} showError={showError} />
        </>
      )}
      <ul className="read-later-list">
        {items.map(({ url, title }) => (
          <li key={url} className="read-later-item">
            <div className="read-later-text">
              <div className="read-later-title">{title}</div>
              <div className="read-later-url">{url}</div>
            </div>
            <button aria-label={`Reopen: ${title}`} onClick={() => readLater.reopen(url)}>
              Reopen
            </button>
            <button aria-label={`Remove from list: ${title}`} onClick={() => removeItem(url)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
