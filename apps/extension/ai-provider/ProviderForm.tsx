import { useState } from 'react';
import type { ModelSettings } from '@tab-organiser/ai';
import { CloudProviderFields } from './CloudProviderFields';
import { LocalServerFields } from './LocalServerFields';
import './ai-provider.css';

type Provider = ModelSettings['provider'];

const PROVIDERS: { id: Provider; name: string; detail: string }[] = [
  {
    id: 'chrome-nano',
    name: "Chrome's built-in AI",
    detail: 'Gemini Nano. Runs on this computer. Nothing else to install.',
  },
  {
    id: 'local-server',
    name: 'Local server',
    detail: 'Your own models in Ollama, LM Studio or similar.',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    detail: 'Cloud models, paid for with your own key. Sends your tab titles and URLs to OpenAI.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    detail:
      'Cloud models, paid for with your own key. Sends your tab titles and URLs to Anthropic.',
  },
];

/** Chooses the AI provider. The built-in one saves at once. Others ask for details first. */
export function ProviderForm({
  settings,
  onSave,
}: {
  settings: ModelSettings;
  onSave(settings: ModelSettings): void;
}) {
  const [provider, setProvider] = useState<Provider>(settings.provider);

  function pick(next: Provider) {
    setProvider(next);
    if (next === 'chrome-nano') onSave({ provider: next });
  }

  return (
    <>
      <fieldset className="provider-list">
        <legend>AI provider</legend>
        {PROVIDERS.map(({ id, name, detail }) => (
          <label key={id}>
            <input
              type="radio"
              name="provider"
              checked={provider === id}
              onChange={() => pick(id)}
            />
            <span>
              {name}
              <small>{detail}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {provider === 'local-server' && (
        <LocalServerFields
          saved={settings.provider === 'local-server' ? settings : undefined}
          onSave={onSave}
        />
      )}
      {(provider === 'openai' || provider === 'anthropic') && (
        <CloudProviderFields
          // A new key per provider clears the form, so one provider's key can't reach the other.
          key={provider}
          provider={provider}
          saved={settings.provider === provider ? settings : undefined}
          onSave={onSave}
        />
      )}
    </>
  );
}
