import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createProviderChoice } from './provider-choice';

/** The key in `chrome.storage.local`, for noticing changes. */
export const PROVIDER_KEY = 'aiProvider';

/** The saved choice of AI provider. Works in every page and the service worker. */
export const providerChoice = createProviderChoice(chromeSavedValue('local', PROVIDER_KEY));
