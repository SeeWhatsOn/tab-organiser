import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { createAgeThreshold, DEFAULT_STALE_AFTER_HOURS } from './age-threshold';
import { chromeAgeThresholdStore } from './chrome-age-threshold-store';

const ageThreshold = createAgeThreshold(chromeAgeThresholdStore);

/** Loads the saved age threshold and saves changes to it. */
export function useAgeThreshold(showError: ShowError): {
  /** Undefined until the threshold has been read. */
  staleAfterHours: number | undefined;
  saveStaleAfterHours(hours: number): void;
} {
  const [staleAfterHours, setStaleAfterHours] = useState<number>();

  useEffect(() => {
    ageThreshold
      .load()
      .then(setStaleAfterHours)
      .catch((e: unknown) => {
        // Suggestions wait for a threshold, so carry on with the default.
        setStaleAfterHours(DEFAULT_STALE_AFTER_HOURS);
        showError(`Could not read your tab age setting: ${errorMessage(e)}`);
      });
  }, [showError]);

  function saveStaleAfterHours(hours: number) {
    showError();
    ageThreshold
      .save(hours)
      .then(() => setStaleAfterHours(hours))
      .catch((e: unknown) => showError(`Could not save your tab age setting: ${errorMessage(e)}`));
  }

  return { staleAfterHours, saveStaleAfterHours };
}
