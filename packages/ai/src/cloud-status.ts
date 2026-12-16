import { keyProblem, replyProblem, unreachable } from './cloud-problem';
import { ANTHROPIC_BROWSER_HEADERS, cloudProviders } from './cloud-providers';
import type { CloudSettings } from './model-settings';
import type { ModelStatus } from './model-status';

const REPLY_TIMEOUT_MS = 10_000;

/**
 * Checks the key and model by looking the model up, which is free and sends no tab data. It can't
 * tell if the account has run out of credit. The first prompt shows that.
 */
export async function cloudStatus(
  settings: CloudSettings,
  fetchFn: typeof fetch = fetch,
): Promise<ModelStatus> {
  const badKey = keyProblem(settings);
  if (badKey) return { state: 'unavailable', ...badKey };

  const { baseUrl } = cloudProviders[settings.provider];
  try {
    const reply = await fetchFn(`${baseUrl}/models/${encodeURIComponent(settings.model)}`, {
      headers: keyHeaders(settings),
      signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
    });
    if (reply.ok) return { state: 'ready' };
    return { state: 'unavailable', ...replyProblem(settings, reply.status, await reply.text()) };
  } catch {
    return { state: 'unavailable', ...unreachable(settings) };
  }
}

function keyHeaders({ provider, apiKey }: CloudSettings): Record<string, string> {
  switch (provider) {
    case 'openai':
      return { authorization: `Bearer ${apiKey}` };
    case 'anthropic':
      return {
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
        ...ANTHROPIC_BROWSER_HEADERS,
      };
  }
}
