import { useState } from 'react';
import { saveToChromeBookmarks } from './chrome-bookmark-copy';
import { errorMessage } from '../messages/error-message';
import type { ReadLaterItem } from './read-later-list';
import type { ShowError } from '../messages/show-error';

/** Saves the whole list into the "Read later" bookmark folder in one click. */
export function SaveToBookmarksButton({
  items,
  showError,
}: {
  items: readonly ReadLaterItem[];
  showError: ShowError;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState('');

  function save() {
    // A second click mid-save could create the folder or bookmarks twice.
    if (isSaving) return;
    setIsSaving(true);
    setStatus('');
    showError();
    saveToChromeBookmarks(items)
      .then(({ added, skipped }) => setStatus(`Added ${added}, already there ${skipped}.`))
      .catch((e: unknown) => showError(`Could not save to bookmarks: ${errorMessage(e)}`))
      .finally(() => setIsSaving(false));
  }

  return (
    <div className="read-later-actions">
      <button aria-disabled={isSaving} onClick={save}>
        Save list to bookmarks
      </button>
      <span role="status">{status}</span>
    </div>
  );
}
