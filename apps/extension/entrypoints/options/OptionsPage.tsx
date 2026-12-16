import { useState } from 'react';
import { cloudProviders, type ModelSettings } from '@tab-organiser/ai';
import { ProviderForm } from '../../ai-provider/ProviderForm';
import { useProviderChoice } from '../../ai-provider/use-provider-choice';
import { AiSetupMessage } from '../../ai-status/AiSetupMessage';
import { useModelStatus } from '../../ai-status/use-model-status';
import './options.css';

/** The settings page: pick an AI provider and see whether it works. */
export function OptionsPage() {
  const [error, setError] = useState<string>();
  const { settings, save } = useProviderChoice(setError);
  const setup = useModelStatus(settings, setError);

  return (
    <main>
      <h1>Settings</h1>
      {error && <p role="alert">{error}</p>}
      {settings && (
        <>
          <ProviderForm settings={settings} onSave={save} />
          <h2>In use now</h2>
          <p>{describe(settings)}</p>
          {setup.status?.state === 'ready' && <p role="status">Ready to use.</p>}
          <AiSetupMessage setup={setup} />
        </>
      )}
    </main>
  );
}

function describe(settings: ModelSettings): string {
  switch (settings.provider) {
    case 'chrome-nano':
      return "Chrome's built-in AI (Gemini Nano)";
    case 'local-server':
      return `${settings.model} at ${settings.baseUrl}`;
    case 'openai':
    case 'anthropic':
      return `${settings.model} from ${cloudProviders[settings.provider].name}`;
  }
}
