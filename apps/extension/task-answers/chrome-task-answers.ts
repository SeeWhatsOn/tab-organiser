import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createAnswerList } from './answer-list';
import { createDailyQuestion } from './daily-question';

const ANSWERS_KEY = 'taskAnswers';
const QUESTION_KEY = 'taskQuestion';

/** Where the user said pages belong, kept in `chrome.storage.local`. Never sent off this computer. */
export const taskAnswers = createAnswerList(chromeSharedValue('local', ANSWERS_KEY));

/** Whether to ask, and what was asked last, kept in `chrome.storage.local`. */
export const dailyQuestion = createDailyQuestion(chromeSharedValue('local', QUESTION_KEY));

/** Calls back when answers or the question change, from any page. Returns a way to stop. */
export function onTaskAnswersChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>) {
    if (ANSWERS_KEY in changes || QUESTION_KEY in changes) callback();
  }
  browser.storage.local.onChanged.addListener(listener);
  return () => browser.storage.local.onChanged.removeListener(listener);
}
