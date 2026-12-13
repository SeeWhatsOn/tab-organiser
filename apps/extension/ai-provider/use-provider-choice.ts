import { useEffect, useState } from 'react';
import type { ModelSettings } from '@tab-organiser/models';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { chromeProviderStore } from './chrome-provider-store';
import { createProviderChoice } from './provider-choice';
import { dropOtherServerAccess } from './server-access';

const providerChoice = createProviderChoice(chromeProviderStore);

/** Loads the saved provider choice and saves changes to it. */
export function useProviderChoice(showError: ShowError): {
  /** Undefined until the choice has been read. */
  settings: ModelSettings | undefined;
  save(settings: ModelSettings): void;
} {
  const [settings, setSettings] = useState<ModelSettings>();

  useEffect(() => {
    providerChoice
      .load()
      .then(setSettings)
      .catch((e: unknown) => showError(`Could not read your AI settings: ${errorMessage(e)}`));
  }, [showError]);

  function save(next: ModelSettings) {
    showError();
    providerChoice
      .save(next)
      .then(() => {
        setSettings(next);
        dropOtherServerAccess(next.provider === 'local-server' ? next.baseUrl : undefined).catch(
          (e: unknown) => showError(`Could not remove old server access: ${errorMessage(e)}`),
        );
      })
      .catch((e: unknown) => showError(`Could not save your AI settings: ${errorMessage(e)}`));
  }

  return { settings, save };
}
