import { useState } from 'react';
import {
  listLocalModels,
  parseServerAddress,
  staysOnThisComputer,
  type LocalServerSettings,
  type ModelProblem,
} from '@tab-organiser/models';
import { errorMessage } from '../read-later/error-message';
import { requestServerAccess } from './server-access';
import { SharingWarning } from './SharingWarning';

const ADDRESS_SUGGESTIONS = [
  { name: 'Ollama', address: 'http://localhost:11434/v1' },
  { name: 'LM Studio', address: 'http://localhost:1234/v1' },
];

/** The server the user has connected to, and the models it offers. */
type Connection = { baseUrl: string; models: string[] };

/** Connects to a local server, then lets the user pick one of its models and save. */
export function LocalServerFields({
  saved,
  onSave,
}: {
  saved: LocalServerSettings | undefined;
  onSave(settings: LocalServerSettings): void;
}) {
  const [address, setAddress] = useState(saved?.baseUrl ?? '');
  const [connection, setConnection] = useState<Connection>();
  const [isConnecting, setIsConnecting] = useState(false);
  const [problem, setProblem] = useState<ModelProblem>();
  const [model, setModel] = useState('');
  const [accepted, setAccepted] = useState(false);

  const draft: LocalServerSettings | undefined = connection && {
    provider: 'local-server',
    baseUrl: connection.baseUrl,
    model,
  };
  const needsWarning = draft !== undefined && !staysOnThisComputer(draft);

  function editAddress(next: string) {
    setAddress(next);
    setConnection(undefined);
    setProblem(undefined);
    setAccepted(false);
  }

  function pickModel(next: string) {
    setModel(next);
    setAccepted(false);
  }

  function connect() {
    const baseUrl = parseServerAddress(address);
    if (!baseUrl) {
      setProblem({ message: 'Enter an address like http://localhost:11434/v1.' });
      return;
    }
    // Chrome only shows its permission prompt if this runs straight from the click.
    const access = requestServerAccess(baseUrl);
    setIsConnecting(true);
    setProblem(undefined);
    access
      .then((isAllowed) =>
        isAllowed
          ? listLocalModels(baseUrl, location.origin)
          : { problem: { message: `Chrome needs your permission to reach ${baseUrl}.` } },
      )
      .then((found) => {
        if ('problem' in found) {
          setProblem(found.problem);
          return;
        }
        if (found.models.length === 0) {
          setProblem({ message: 'The server has no models yet. Download one there first.' });
          return;
        }
        setAddress(baseUrl);
        setConnection({ baseUrl, models: found.models });
        pickModel(saved && found.models.includes(saved.model) ? saved.model : '');
      })
      .catch((e: unknown) => setProblem({ message: `Could not connect: ${errorMessage(e)}` }))
      .finally(() => setIsConnecting(false));
  }

  return (
    <>
      <form
        className="provider-field"
        onSubmit={(event) => {
          event.preventDefault();
          connect();
        }}
      >
        <label htmlFor="server-address">Server address</label>
        <input
          id="server-address"
          list="server-addresses"
          value={address}
          disabled={isConnecting}
          placeholder="http://localhost:11434/v1"
          spellCheck={false}
          onChange={(event) => editAddress(event.target.value)}
        />
        <datalist id="server-addresses">
          {ADDRESS_SUGGESTIONS.map((suggestion) => (
            <option key={suggestion.address} value={suggestion.address}>
              {suggestion.name}
            </option>
          ))}
        </datalist>
        <button type="submit" disabled={isConnecting}>
          {isConnecting ? 'Connecting…' : 'Connect'}
        </button>
      </form>

      {problem && (
        <p role="alert">
          {problem.message}{' '}
          {problem.help && (
            <a href={problem.help.url} target="_blank" rel="noreferrer">
              {problem.help.label}
            </a>
          )}
        </p>
      )}

      {connection && draft && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSave(draft);
          }}
        >
          <div className="provider-field">
            <label htmlFor="server-model">Model</label>
            <select
              id="server-model"
              value={model}
              onChange={(event) => pickModel(event.target.value)}
            >
              <option value="">Choose a model</option>
              {connection.models.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          {needsWarning && (
            <SharingWarning
              recipient={recipientName(draft)}
              accepted={accepted}
              onChange={setAccepted}
            />
          )}
          <button type="submit" disabled={!model || (needsWarning && !accepted)}>
            Save
          </button>
        </form>
      )}
    </>
  );
}

// A server on this computer only needs the warning when its model runs in Ollama's cloud.
function recipientName({ baseUrl }: LocalServerSettings): string {
  const isServerHere = staysOnThisComputer({ provider: 'local-server', baseUrl, model: '' });
  return isServerHere ? "Ollama's cloud service" : new URL(baseUrl).host;
}
