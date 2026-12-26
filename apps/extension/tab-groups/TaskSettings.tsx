import { useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { savedTasks } from './chrome-saved-tasks';

/** Says what is saved about tasks, and lets the user delete it. */
export function TaskSettings({ showError }: { showError: ShowError }) {
  const [status, setStatus] = useState('');

  function clear() {
    showError();
    setStatus('');
    savedTasks
      .clear()
      .then(() =>
        setStatus(
          'Deleted. Your open tabs are sorted again when you next open the Tab Overdrive page.',
        ),
      )
      .catch((e: unknown) => showError(`Could not delete your saved tasks: ${errorMessage(e)}`));
  }

  return (
    <section aria-labelledby="task-settings-heading">
      <h2 id="task-settings-heading">Saved tasks</h2>
      <p>
        The address and task of each tab the AI sorts are saved on this computer, so it is asked
        about a page only once. They are deleted 30 days after the page was last open. Incognito
        tabs are never sorted or saved.
      </p>
      <button onClick={clear}>Delete saved tasks</button>
      <p role="status">{status}</p>
    </section>
  );
}
