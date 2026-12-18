import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createSavedTasks } from './saved-tasks';

/** The key in `chrome.storage.local`, for noticing changes. Older than the word "task". */
export const TASKS_KEY = 'tabTopics';

/** The tasks found so far. They stay on this computer until the user clears them. */
export const savedTasks = createSavedTasks(chromeSharedValue('local', TASKS_KEY));
