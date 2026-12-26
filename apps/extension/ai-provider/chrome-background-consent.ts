import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createBackgroundConsent } from './background-consent';

/** The key in `chrome.storage.local`, for noticing changes. */
export const CONSENT_KEY = 'backgroundAiConsent';

/** The saved consent for sending tabs in the background. Works in every page and the worker. */
export const backgroundConsent = createBackgroundConsent(chromeSavedValue('local', CONSENT_KEY));
