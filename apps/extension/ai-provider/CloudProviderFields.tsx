import { useRef, useState } from 'react';
import { cloudProviders, type CloudProvider, type CloudSettings } from '@tab-organiser/ai';
import { errorMessage } from '../messages/error-message';
import { requestServerAccess } from './server-access';
import { SharingWarning } from './SharingWarning';

/** Takes the user's own key and a model for one cloud provider. Nothing is sent before Save. */
export function CloudProviderFields({
  provider,
  saved,
  onSave,
}: {
  provider: CloudProvider;
  saved: CloudSettings | undefined;
  onSave(settings: CloudSettings): void;
}) {
  const { name, baseUrl, keysUrl, models } = cloudProviders[provider];
  const [typedKey, setTypedKey] = useState('');
  const [model, setModel] = useState(saved?.model ?? '');
  const [accepted, setAccepted] = useState(false);
  const [problem, setProblem] = useState<string>();
  const keyField = useRef<HTMLInputElement>(null);

  const savedKey = saved?.apiKey ?? '';
  const apiKey = typedKey.trim() || savedKey;
  // A saved model may have left our list since, so keep showing it.
  const isUnlisted = model !== '' && !models.some(({ id }) => id === model);

  const isComplete = Boolean(apiKey && model && accepted);

  function save() {
    if (!isComplete) {
      setProblem('Add a key, choose a model and accept the warning first. Nothing was saved.');
      return;
    }
    setProblem(undefined);
    // Chrome only shows its permission prompt if this runs straight from the click.
    requestServerAccess(baseUrl)
      .then((isAllowed) => {
        if (!isAllowed) {
          setProblem(`Chrome needs your permission to reach ${name}. Nothing was saved.`);
          return;
        }
        onSave({ provider, apiKey, model });
        setTypedKey('');
        setAccepted(false);
      })
      .catch((e: unknown) => setProblem(`Could not ask Chrome for access: ${errorMessage(e)}`));
  }

  function deleteKey(settings: CloudSettings) {
    onSave({ ...settings, apiKey: '' });
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    keyField.current?.focus();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="provider-field">
        <label htmlFor="cloud-key">{name} API key</label>
        <input
          ref={keyField}
          id="cloud-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={typedKey}
          placeholder={savedKey ? 'Saved. Type a new key to replace it' : 'Paste your key'}
          aria-describedby="cloud-key-note"
          onChange={(event) => setTypedKey(event.target.value)}
        />
        {saved && savedKey && (
          <button type="button" onClick={() => deleteKey(saved)}>
            Delete key
          </button>
        )}
        <small id="cloud-key-note">
          Your key is stored unencrypted on this computer. It is never synced, and it is deleted if
          you switch to another provider.{' '}
          <a href={keysUrl} target="_blank" rel="noreferrer">
            Create an {name} key
          </a>
        </small>
      </div>

      <div className="provider-field">
        <label htmlFor="cloud-model">Model</label>
        <select id="cloud-model" value={model} onChange={(event) => setModel(event.target.value)}>
          <option value="">Choose a model</option>
          {isUnlisted && <option>{model}</option>}
          {models.map(({ id, name: modelName, detail }) => (
            <option key={id} value={id}>
              {modelName} ({detail})
            </option>
          ))}
        </select>
      </div>

      <SharingWarning recipient={name} accepted={accepted} onChange={setAccepted} />
      {problem && <p role="alert">{problem}</p>}
      <button type="submit" aria-disabled={!isComplete}>
        Save
      </button>
    </form>
  );
}
