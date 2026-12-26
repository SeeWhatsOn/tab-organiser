import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createAgeThreshold } from './age-threshold';

/** The age as saved, for `loadRules`, which must notice damage that `ageThreshold` repairs. */
export const ageThresholdStore = chromeSavedValue('local', 'staleAfterHours');

/** The saved age at which an unused tab counts as stale. */
export const ageThreshold = createAgeThreshold(ageThresholdStore);
