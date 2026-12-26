import { useEffect, useState } from 'react';
import { staysOnThisComputer, type ModelSettings } from '@tab-organiser/ai';
import { backgroundConsent, CONSENT_KEY } from '../../ai-provider/chrome-background-consent';
import { PROVIDER_KEY, providerChoice } from '../../ai-provider/chrome-provider-choice';
import { errorMessage } from '../../messages/error-message';
import type { ShowError } from '../../messages/show-error';

/**
 * Turns background sorting on or off. An AI that isn't on this computer needs its own yes. That shows
 * with sorting off too, because it also covers the summaries of saved groups.
 */
export function BackgroundSortFields({
  isOn,
  onToggle,
  showError,
}: {
  isOn: boolean;
  onToggle(isOn: boolean): void;
  showError: ShowError;
}) {
  const [settings, setSettings] = useState<ModelSettings>();
  const [hasConsent, setHasConsent] = useState(false);

  useEffect(() => {
    async function reload() {
      const saved = await providerChoice.load();
      setHasConsent(await backgroundConsent.isGiven(saved));
      setSettings(saved);
    }
    const update = () =>
      void reload().catch((e: unknown) =>
        showError(`Could not read your AI settings: ${errorMessage(e)}`),
      );
    const listener = (changes: Record<string, unknown>) => {
      if (PROVIDER_KEY in changes || CONSENT_KEY in changes) update();
    };
    update();
    browser.storage.local.onChanged.addListener(listener);
    return () => browser.storage.local.onChanged.removeListener(listener);
  }, [showError]);

  function setConsent(isGiven: boolean) {
    if (!settings) return;
    showError();
    (isGiven ? backgroundConsent.give(settings) : backgroundConsent.withdraw()).catch(
      (e: unknown) => showError(`Could not save your choice: ${errorMessage(e)}`),
    );
  }

  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={isOn}
          onChange={(event) => onToggle(event.target.checked)}
        />{' '}
        Sort new tabs in the background
        <small className="autopilot-note">
          Asks the AI which task new tabs belong to without you opening the Tab Overdrive page. When
          off, tabs are only sorted when you open that page.
        </small>
      </label>
      {settings && !staysOnThisComputer(settings) && (
        <div className="autopilot-consent">
          <p>
            <strong>Your AI isn’t on this computer.</strong> Tab titles and URLs would be sent to{' '}
            {recipientOf(settings)} when you aren’t looking: to sort new tabs, and to write a
            summary of each group it saves. Incognito tabs and protected sites are never sent. You
            may pay for each request.
          </p>
          <label>
            <input
              type="checkbox"
              checked={hasConsent}
              onChange={(event) => setConsent(event.target.checked)}
            />{' '}
            I understand, send them in the background
          </label>
        </div>
      )}
    </>
  );
}

function recipientOf(settings: ModelSettings): string {
  switch (settings.provider) {
    case 'chrome-nano':
      return 'Chrome';
    case 'local-server':
      return `${settings.model} through ${settings.baseUrl}`;
    case 'openai':
      return 'OpenAI';
    case 'anthropic':
      return 'Anthropic';
  }
}
