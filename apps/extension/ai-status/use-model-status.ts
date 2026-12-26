import { useEffect, useState } from 'react';
import { downloadModel, type ModelSettings, type ModelStatus } from '@tab-organiser/ai';
import { getProviderStatus } from '../ai-provider/provider-status';
import { findReadyAi, type ReadyAi } from '../ai-provider/ready-ai';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';

const DOWNLOAD_CHECK_MS = 3_000;

/** The model's status, plus the download the popup can start. */
export type ModelSetup = {
  /** Undefined until the first check finishes. */
  status: ModelStatus | undefined;
  /** The AI to use now: the chosen one, or its backup. Undefined if none is ready. */
  toUse: ModelSettings | undefined;
  isBackup: boolean;
  /** Undefined when a download is running but Chrome hasn't told this popup how far it is. */
  percent: number | undefined;
  download(): void;
};

/** A status and the settings it belongs to, so a late answer can't describe another model. */
type Checked = ReadyAi & { settings: ModelSettings; percent?: number };

/** Checks the chosen model when it is loaded or changed, and follows a download until it ends. */
export function useModelStatus(
  settings: ModelSettings | undefined,
  showError: ShowError,
): ModelSetup {
  const [checked, setChecked] = useState<Checked>();
  const {
    status,
    percent,
    toUse,
    isBackup = false,
  }: Partial<Checked> = checked && checked.settings === settings ? checked : {};

  useEffect(() => {
    if (!settings) return undefined;
    const current = settings;
    let isCurrent = true;
    function check() {
      findReadyAi(current, getProviderStatus).then((next) => {
        if (isCurrent) setChecked({ settings: current, ...next });
      });
    }
    if (!status) check();
    // A download can outlive the popup that started it, so keep checking until it ends.
    // With a percentage, this popup is already following the download and will hear when it ends.
    const isUnfollowed = status?.state === 'downloading' && percent === undefined;
    const timer = isUnfollowed ? setInterval(check, DOWNLOAD_CHECK_MS) : undefined;
    // The user may have just left to start or fix their server, so check again when they return.
    if (status?.state === 'unavailable') window.addEventListener('focus', check);
    return () => {
      isCurrent = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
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
      .then(() => findReadyAi(settings, getProviderStatus))
      .then(update);
  }

  return { status, percent, toUse, isBackup, download };
}
