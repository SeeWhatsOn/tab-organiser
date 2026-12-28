import { useEffect, useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { dailyQuestion, onTaskAnswersChange, taskAnswers } from './chrome-task-answers';

/** Turns the daily question on or off, and lets the user delete their answers. */
export function AnswerSettings({ showError }: { showError: ShowError }) {
  const [view, setView] = useState<{ isOn: boolean; count: number }>();
  const [status, setStatus] = useState('');

  useEffect(() => {
    function reload() {
      Promise.all([dailyQuestion.isOn(), taskAnswers.list()])
        .then(([isOn, answers]) => setView({ isOn, count: answers.length }))
        .catch((e: unknown) => showError(`Could not read your answers: ${errorMessage(e)}`));
    }
    reload();
    return onTaskAnswersChange(reload);
  }, [showError]);

  function run(change: Promise<void>, done: string) {
    showError();
    setStatus('');
    change
      .then(() => setStatus(done))
      .catch((e: unknown) => showError(`Could not save that: ${errorMessage(e)}`));
  }

  if (!view) return null;
  return (
    <section aria-labelledby="answer-settings-heading">
      <h2 id="answer-settings-heading">Your answers about tasks</h2>
      <label>
        <input
          type="checkbox"
          checked={view.isOn}
          aria-describedby="answer-settings-help"
          onChange={({ target }) => run(dailyQuestion.turn(target.checked), 'Saved.')}
        />{' '}
        Ask me now and then if a task has the right tabs
      </label>
      <p id="answer-settings-help">
        One question a day at most, on the Tab Overdrive page, and never during a focus. Moving a
        tab from one named tab group to another counts as an answer too, even with this off.
      </p>
      <p>
        Saved answers: {view.count}. Each is a page’s title, address and task. They stay on this
        computer. If you delete them, pages go back to the task the AI gave them.
      </p>
      <button disabled={view.count === 0} onClick={() => run(deleteAnswers(), 'Deleted.')}>
        Delete my answers
      </button>
      <p role="status">{status}</p>
    </section>
  );
}

async function deleteAnswers(): Promise<void> {
  await taskAnswers.clear();
  await dailyQuestion.forgetTasks();
}
