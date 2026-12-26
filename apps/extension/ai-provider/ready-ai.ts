import type { ModelSettings, ModelStatus } from '@tab-organiser/ai';

/** The AI that can be used now, and how the chosen one is doing. */
export type ReadyAi = {
  /** About the AI the user chose, even while the backup is used. */
  status: ModelStatus;
  /** Missing if no AI can be used now. */
  toUse?: ModelSettings;
  /** Set while Chrome's own AI stands in for the chosen one. */
  isBackup?: boolean;
};

const BACKUP: ModelSettings = { provider: 'chrome-nano' };

/**
 * Finds the AI to use: the chosen one, or Chrome's own while a local server isn't ready. The backup
 * runs on this computer, so tabs never go anywhere the user didn't choose. A cloud AI has no backup,
 * because someone who picked one wants that one.
 */
export async function findReadyAi(
  chosen: ModelSettings,
  getStatus: (settings: ModelSettings) => Promise<ModelStatus>,
): Promise<ReadyAi> {
  const status = await getStatus(chosen);
  if (status.state === 'ready') return { status, toUse: chosen };
  if (chosen.provider !== 'local-server') return { status };
  const isBackupReady = (await getStatus(BACKUP)).state === 'ready';
  return isBackupReady ? { status, toUse: BACKUP, isBackup: true } : { status };
}
