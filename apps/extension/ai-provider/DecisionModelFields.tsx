import { useEffect, useRef, useState } from 'react';
import {
  createDecide,
  listLocalModels,
  modelServerAddress,
  parseDecisionSettings,
  type DecisionSettings,
} from '@tab-organiser/ai';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { chromeProviderStore } from './chrome-provider-store';
import { loadDecisionModel, saveDecisionModel } from './decision-choice';
import { createProviderChoice } from './provider-choice';
import { dropOtherServerAccess, requestServerAccess } from './server-access';

const OLLAMA_ADDRESS = 'http://localhost:11434/v1';
const SUGGESTED_MODEL = 'clef-flash';

const providerChoice = createProviderChoice(chromeProviderStore);

/**
 * Turns sorting with a decision model on or off. It must run on this computer. Saving checks
 * that it answers, and says what to fix if it doesn't.
 */
export function DecisionModelFields({ showError }: { showError: ShowError }) {
  const [saved, setSaved] = useState<DecisionSettings | null>();
  const [models, setModels] = useState<string[]>();
  const [model, setModel] = useState(SUGGESTED_MODEL);
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    loadDecisionModel()
      .then((found) => setSaved(found ?? null))
      .catch((e: unknown) => showError(`Could not read your sorting settings: ${errorMessage(e)}`));
  }, [showError]);

  function connect() {
    if (isBusy) return;
    // Chrome only shows its permission prompt if this runs straight from the click.
    const access = requestServerAccess(OLLAMA_ADDRESS);
    setIsBusy(true);
    setProblem(undefined);
    access
      .then(async (isAllowed) => {
        if (!isAllowed)
          return setProblem(`Chrome needs your permission to reach ${OLLAMA_ADDRESS}.`);
        const found = await listLocalModels(OLLAMA_ADDRESS, location.origin);
        if ('problem' in found) return setProblem(found.problem.message);
        setModels(found.models);
        setModel(found.models.find((name) => name.startsWith(SUGGESTED_MODEL)) ?? '');
      })
      .catch((e: unknown) => setProblem(`Could not connect: ${errorMessage(e)}`))
      .finally(() => setIsBusy(false));
  }

  async function turnOn() {
    if (isBusy) return;
    if (!model) {
      setProblem('Choose a model first.');
      return;
    }
    const settings = parseDecisionSettings({ baseUrl: OLLAMA_ADDRESS, model });
    if (!settings) {
      setProblem(`"${model}" runs off this computer, so it can't sort tabs. Choose another.`);
      return;
    }
    setIsBusy(true);
    setProblem(undefined);
    try {
      // A small question shows straight away whether the model can make decisions.
      await createDecide(settings, location.origin)('A settings check.', {
        check: { type: 'noul', instructions: 'Is this a settings check?' },
      });
      await saveDecisionModel(settings);
      setSaved(settings);
      // The clicked button is about to disappear, so give keyboard focus a place to go.
      heading.current?.focus();
    } catch (e: unknown) {
      setProblem(errorMessage(e));
    } finally {
      setIsBusy(false);
    }
  }

  function turnOff() {
    saveDecisionModel(undefined)
      .then(async () => {
        setSaved(null);
        setModels(undefined);
        heading.current?.focus();
        const text = await providerChoice.load();
        await dropOtherServerAccess(modelServerAddress(text));
      })
      .catch((e: unknown) => showError(`Could not save your sorting settings: ${errorMessage(e)}`));
  }

  if (saved === undefined) return null;
  return (
    <section>
      <h2 ref={heading} tabIndex={-1}>
        Sorting tabs into tasks
      </h2>
      <p>
        A decision model such as Clef Flash, in Ollama on this computer, can pick the task each new
        tab belongs to. It is quicker than the AI above, which still names new tasks.
      </p>
      {saved ? (
        <>
          <p role="status">
            On: {saved.model} at {saved.baseUrl}.
          </p>
          <button type="button" onClick={turnOff}>
            Turn off
          </button>
        </>
      ) : models ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void turnOn();
          }}
        >
          <div className="provider-field">
            <label htmlFor="decision-model">Decision model</label>
            <select
              ref={focusOnce}
              id="decision-model"
              value={model}
              onChange={(event) => setModel(event.target.value)}
            >
              <option value="">Choose a model</option>
              {models.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <button type="submit" aria-disabled={!model || isBusy}>
            {isBusy ? 'Checking…' : 'Turn on'}
          </button>
        </form>
      ) : (
        <button type="button" aria-disabled={isBusy} onClick={connect}>
          {isBusy ? 'Connecting…' : 'Connect to Ollama'}
        </button>
      )}
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}

/** Focuses a button or field when it appears, because the button before it is gone. */
function focusOnce(element: HTMLElement | null) {
  element?.focus();
}
