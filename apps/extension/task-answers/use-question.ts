import { useEffect, useState } from 'react';
import { onAutopilotChange } from '../autopilot/chrome-autopilot-store';
import { errorMessage } from '../messages/error-message';
import { onSessionsChange } from '../sessions/chrome-sessions';
import { loadQuestion } from './answer-question';
import { onTaskAnswersChange } from './chrome-task-answers';
import type { TaskToCheck } from './daily-question';

/** The question to show, if there is one. It goes away when a focus starts. */
export function useQuestion(): TaskToCheck | undefined {
  const [question, setQuestion] = useState<TaskToCheck>();
  useEffect(() => {
    function reload() {
      // Not while hidden, because the question of the day would be used up unseen.
      if (document.hidden) return;
      loadQuestion()
        .then((next) =>
          // The one on screen stays as it is, so the list can't change under the user.
          setQuestion((shown) => (shown?.task === next?.task ? shown : next)),
        )
        .catch((e: unknown) => {
          // Whatever can't be read is reported where it is used. A question can wait.
          setQuestion(undefined);
          console.error(`Question about tasks: ${errorMessage(e)}`);
        });
    }
    reload();
    document.addEventListener('visibilitychange', reload);
    const stops = [
      // A focus is a session.
      onSessionsChange(reload),
      onAutopilotChange(reload),
      onTaskAnswersChange(reload),
    ];
    return () => {
      document.removeEventListener('visibilitychange', reload);
      for (const stop of stops) stop();
    };
  }, []);
  return question;
}
