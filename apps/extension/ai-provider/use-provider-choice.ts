import { useEffect, useState } from 'react';
import { modelServerAddress, type ModelSettings } from '@tab-organiser/ai';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { chromeProviderStore } from './chrome-provider-store';
import { loadDecisionModel } from './decision-choice';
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
        loadDecisionModel()
          .then((decision) => dropOtherServerAccess(modelServerAddress(next), decision?.baseUrl))
          .catch((e: unknown) =>
            showError(`Could not remove old server access: ${errorMessage(e)}`),
          );
      })
      .catch((e: unknown) => showError(`Could not save your AI settings: ${errorMessage(e)}`));
  }

  return { settings, save };
}
