import { useEffect, useState } from 'react';
import {
  downloadModel,
  getModelStatus,
  type ModelSettings,
  type ModelStatus,
} from '@tab-organiser/models';
import { hasServerAccess } from '../ai-provider/server-access';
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

/** A status and the settings it belongs to, so a late answer can't describe another model. */
type Checked = { settings: ModelSettings; status: ModelStatus; percent?: number };

/** Checks the chosen model when it is loaded or changed, and follows a download until it ends. */
export function useModelStatus(
  settings: ModelSettings | undefined,
  showError: ShowError,
): ModelSetup {
  const [checked, setChecked] = useState<Checked>();
  const { status, percent } = checked && checked.settings === settings ? checked : {};

  useEffect(() => {
    if (!settings) return undefined;
    const current = settings;
    let isCurrent = true;
    function check() {
      readStatus(current).then((next) => {
        if (isCurrent) setChecked({ settings: current, status: next });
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
    if (!settings) return;
    // Ignores news about this download once the user has switched to another model.
    function update(next: Omit<Checked, 'settings'>) {
      setChecked((latest) =>
        latest && latest.settings === settings ? { settings, ...next } : latest,
      );
    }
    showError();
    update({ status: { state: 'downloading' }, percent: 0 });
    downloadModel(settings, (next) => update({ status: { state: 'downloading' }, percent: next }))
      .catch((e: unknown) => showError(`The AI download failed: ${errorMessage(e)}`))
      // After a failure, the fresh status brings the download button back.
      .then(() => readStatus(settings))
      .then((next) => update({ status: next }));
  }

  return { status, percent, download };
}

async function readStatus(settings: ModelSettings): Promise<ModelStatus> {
  try {
    // Without access, a request fails just like a stopped server, so check this first.
    if (settings.provider === 'local-server' && !(await hasServerAccess(settings.baseUrl))) {
      return {
        state: 'unavailable',
        message: `Chrome isn't allowing access to ${settings.baseUrl}. Open AI settings and connect again.`,
      };
    }
    return await getModelStatus(settings);
  } catch (e: unknown) {
    return {
      state: 'unavailable',
      message: `Could not check the AI model: ${errorMessage(e)}`,
    };
  }
}
