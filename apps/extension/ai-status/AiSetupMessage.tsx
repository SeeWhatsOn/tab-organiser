import type { ModelSetup } from './use-model-status';
import './ai-status.css';

/** Says what the AI model needs before it can be used. Shows nothing once it is ready. */
export function AiSetupMessage({ setup }: { setup: ModelSetup }) {
  if (!setup.status || setup.status.state === 'ready') return null;
  return (
    <section className="ai-setup" aria-labelledby="ai-setup-heading">
      <h2 id="ai-setup-heading">
        {setup.isBackup ? 'Using Chrome’s built-in AI for now' : 'AI suggestions are off'}
      </h2>
      <SetupStep setup={setup} />
      <p className="ai-setup-note">
        {setup.isBackup
          ? 'Your tabs stay on this computer. Your own AI is used again once it’s ready.'
          : 'Everything else still works.'}
      </p>
    </section>
  );
}

function SetupStep({ setup: { status, percent, download } }: { setup: ModelSetup }) {
  switch (status?.state) {
    case 'downloadable':
      return (
        <>
          <p>
            Chrome needs to download its AI model once. It's large, so use Wi-Fi. Your tabs stay on
            this computer.
          </p>
          <button onClick={download}>Download AI model</button>
        </>
      );
    case 'downloading':
      return percent === undefined ? (
        <>
          <p role="status">Downloading the AI model…</p>
          <button onClick={download}>Show progress</button>
        </>
      ) : (
        <>
          <p id="ai-download-label">Downloading the AI model: {percent}%</p>
          <progress aria-labelledby="ai-download-label" max={100} value={percent} />
        </>
      );
    case 'unavailable':
      return (
        <>
          <p role="status">{status.message}</p>
          {status.help && (
            <a href={status.help.url} target="_blank" rel="noreferrer">
              {status.help.label}
            </a>
          )}
        </>
      );
    default:
      return null;
  }
}
