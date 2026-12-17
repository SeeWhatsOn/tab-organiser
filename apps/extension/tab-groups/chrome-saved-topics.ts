import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createSavedTopics } from './saved-topics';

/** The key in `chrome.storage.local`, for noticing changes. */
export const TOPICS_KEY = 'tabTopics';

/** The topics found so far. They stay on this computer until the user clears them. */
export const savedTopics = createSavedTopics(chromeSharedValue('local', TOPICS_KEY));
