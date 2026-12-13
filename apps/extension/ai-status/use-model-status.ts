import { useEffect, useState } from 'react';
import {
  downloadModel,
  getModelStatus,
  type ModelSettings,
  type ModelStatus,
} from '@tab-organiser/models';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';

const DOWNLOAD_CHECK_MS = 3_000;

/** The model's status, plus the download the popup can start. */
export type ModelSetup = {
  /** Undefined until the first check finishes. */
  status: ModelStatus | undefined;
  /** Undefined when a download is running but Chrome hasn't told this popup how far it is. */
  percent: number | undefined;
  download(): void;
};

/** Checks the chosen model when the popup opens, and follows a download until it finishes. */
export function useModelStatus(settings: ModelSettings, showError: ShowError): ModelSetup {
  const [status, setStatus] = useState<ModelStatus>();
  const [percent, setPercent] = useState<number>();

  useEffect(() => {
    let isCurrent = true;
    function check() {
      readStatus(settings).then((next) => {
        if (isCurrent) setStatus(next);
      });
    }
    if (!status) check();
    // A download can outlive the popup that started it, so keep checking until it ends.
    // With a percentage, this popup is already following the download and will hear when it ends.
    const isUnfollowed = status?.state === 'downloading' && percent === undefined;
    const timer = isUnfollowed ? setInterval(check, DOWNLOAD_CHECK_MS) : undefined;
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [settings, status, percent]);

  function download() {
    showError();
    setStatus({ state: 'downloading' });
    setPercent(0);
    downloadModel(settings, setPercent)
      .catch((e: unknown) => showError(`The AI download failed: ${errorMessage(e)}`))
      // After a failure, the fresh status brings the download button back.
      .then(() => readStatus(settings))
      .then((next) => {
        setStatus(next);
        setPercent(undefined);
      });
  }

  return { status, percent, download };
}

function readStatus(settings: ModelSettings): Promise<ModelStatus> {
  return getModelStatus(settings).catch((e: unknown) => ({
    state: 'unavailable',
    message: `Could not check the AI model: ${errorMessage(e)}`,
  }));
}
