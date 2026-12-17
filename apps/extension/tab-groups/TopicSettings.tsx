import { useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { savedTopics } from './chrome-saved-topics';

/** Says what is saved about topics, and lets the user delete it. */
export function TopicSettings({ showError }: { showError: ShowError }) {
  const [status, setStatus] = useState('');

  function clear() {
    showError();
    setStatus('');
    savedTopics
      .clear()
      .then(() =>
        setStatus(
          'Deleted. Your open tabs are sorted again when you next open the Tab Overdrive page.',
        ),
      )
      .catch((e: unknown) => showError(`Could not delete your saved topics: ${errorMessage(e)}`));
  }

  return (
    <section aria-labelledby="topic-settings-heading">
      <h2 id="topic-settings-heading">Saved topics</h2>
      <p>
        The address and topic of each tab the AI sorts are saved on this computer, so it is asked
        about a page only once. They are deleted 30 days after the page was last open. Incognito
        tabs are never sorted or saved.
      </p>
      <button onClick={clear}>Delete saved topics</button>
      <p role="status">{status}</p>
    </section>
  );
}
