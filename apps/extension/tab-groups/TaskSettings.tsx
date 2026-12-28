import { useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { deleteAllTasks } from '../task-cards/chrome-task-cards';

/** Says what is saved about tasks, and lets the user delete it. */
export function TaskSettings({ showError }: { showError: ShowError }) {
  const [status, setStatus] = useState('');

  function clear() {
    showError();
    setStatus('');
    deleteAllTasks()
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
        about a page only once. They are deleted 30 days after the page was last open. Each task
        also has a card with its sites and some page titles, which you can see and edit under Tasks
        on the full page. A card is deleted 30 days after the task was last open, unless you edited
        it, it has a session, or you gave an answer about it. Incognito tabs are never sorted or
        saved.
      </p>
      <p>
        Deleting them also deletes every task card, and your answers about tasks. Your sessions
        stay.
      </p>
      <button onClick={clear}>Delete saved tasks</button>
      <p role="status">{status}</p>
    </section>
  );
}
