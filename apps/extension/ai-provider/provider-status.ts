import {
  getModelStatus,
  modelServerAddress,
  type ModelSettings,
  type ModelStatus,
} from '@tab-organiser/ai';
import { errorMessage } from '../read-later/error-message';
import { hasServerAccess } from './server-access';

/** Reports whether the chosen provider can be used now, including Chrome's access to its server. */
export async function getProviderStatus(settings: ModelSettings): Promise<ModelStatus> {
  try {
    // Without access, a request fails just like a stopped server, so check this first.
    const address = modelServerAddress(settings);
    if (address && !(await hasServerAccess(address))) {
      return {
        state: 'unavailable',
        message: `Chrome isn't allowing access to ${address}. Open AI settings and set it up again.`,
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
