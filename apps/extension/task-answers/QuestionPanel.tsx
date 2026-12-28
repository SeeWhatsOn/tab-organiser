import { isSameTask } from '@tab-organiser/suggestions';
import { useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { tabCount } from '../messages/tab-count';
import { answerQuestion } from './answer-question';
import { dailyQuestion } from './chrome-task-answers';
import type { TaskToCheck } from './daily-question';
import { useQuestion } from './use-question';
import './task-answers.css';

type Props = {
  /** The tasks a tab can be moved to. */
  taskNames: string[];
  showError: ShowError;
  /** Shows the message, and moves keyboard focus off the button that has gone. */
  onAnswered(message: string): void;
};

/** Asks now and then if the tabs of one task are right. Shows nothing most of the time. */
export function QuestionPanel(props: Props) {
  const question = useQuestion();
  // The key starts the choices afresh for each question.
  return question ? <Question key={question.task} question={question} {...props} /> : null;
}

/** The choice for a page that fits no task. A task's name is never empty. */
const NO_TASK = '';

const NOT_MOVED =
  'Your answer is saved, but Chrome did not move every tab. Drag the rest to where they belong.';

function describeAnswer(moved: number): string {
  if (moved === 0) return 'Thanks. Those tabs stay in that task.';
  return `Thanks. Moved ${tabCount(moved)}, and no AI will move ${moved === 1 ? 'it' : 'them'} back.`;
}

function Question({
  question,
  taskNames,
  showError,
  onAnswered,
}: Props & { question: TaskToCheck }) {
  const { task, tabs } = question;
  const [moves, setMoves] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [isBusy, setIsBusy] = useState(false);
  const otherTasks = taskNames.filter((name) => !isSameTask(name, task));

  function choose(url: string, name: string) {
    const next = new Map(moves);
    if (name === task) next.delete(url);
    else next.set(url, name === NO_TASK ? null : name);
    setMoves(next);
  }

  function run(answer: Promise<string>) {
    setIsBusy(true);
    showError();
    answer
      .then(onAnswered)
      .catch((e: unknown) => showError(`Could not save your answer: ${errorMessage(e)}`))
      .finally(() => setIsBusy(false));
  }

  return (
    <section className="task-question" aria-labelledby="task-question-heading">
      <h2 id="task-question-heading">Is this right?</h2>
      <p>
        These tabs were sorted into <strong>{task}</strong>. If one is wrong, choose where it
        belongs.
      </p>
      <ul>
        {tabs.map(({ url, title }) => (
          <li key={url}>
            <span title={url}>{title || url}</span>
            <select
              aria-label={`Task for ${title || url}`}
              disabled={isBusy}
              value={moves.has(url) ? (moves.get(url) ?? NO_TASK) : task}
              onChange={({ target }) => choose(url, target.value)}
            >
              <option value={task}>{task}</option>
              {otherTasks.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value={NO_TASK}>None of these</option>
            </select>
          </li>
        ))}
      </ul>
      <div className="task-question-actions">
        <button
          disabled={isBusy}
          onClick={() =>
            run(
              answerQuestion(question, moves).then((isMoved) =>
                isMoved ? describeAnswer(moves.size) : NOT_MOVED,
              ),
            )
          }
        >
          {moves.size === 0
            ? 'Yes, all of them'
            : `Move ${tabCount(moves.size)}, the rest are right`}
        </button>
        <button
          disabled={isBusy}
          onClick={() =>
            run(
              dailyQuestion
                .close(Date.now())
                .then(() => 'Skipped. The next question is tomorrow at the earliest.'),
            )
          }
        >
          Skip
        </button>
        <button
          disabled={isBusy}
          onClick={() =>
            run(
              dailyQuestion
                .turn(false)
                .then(() => 'Questions are off. You can turn them on in Settings.'),
            )
          }
        >
          Don’t ask again
        </button>
      </div>
      <small>Your answers stay on this computer.</small>
    </section>
  );
}
