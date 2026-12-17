import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { APICallError, generateText, type LanguageModel } from 'ai';
import { keyProblem, replyProblem, unreachable } from './cloud-problem';
import { ANTHROPIC_BROWSER_HEADERS, cloudProviders } from './cloud-providers';
import type { CloudSettings } from './model-settings';

/** Caps what one prompt can cost. Replies are short, but thinking counts towards this too. */
const MAX_OUTPUT_TOKENS = 16_000;

/** Sends one prompt to the chosen cloud model, with the user's key, and returns its reply. */
export async function promptCloudModel(
  settings: CloudSettings,
  prompt: string,
  fetchFn?: typeof fetch,
  signal?: AbortSignal,
): Promise<string> {
  const badKey = keyProblem(settings);
  if (badKey) throw new Error(badKey.message);

  const { name } = cloudProviders[settings.provider];
  const result = await generateText({
    model: cloudModel(settings, fetchFn),
    prompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    maxRetries: 0,
    abortSignal: signal,
    // OpenAI keeps replies for 30 days unless told not to.
    providerOptions: { openai: { store: false } },
  }).catch((e: unknown) => {
    // The original error holds the prompt and the provider's reply, so it isn't kept as a cause.
    throw new Error(failureMessage(settings, e));
  });
  if (result.finishReason === 'content-filter') {
    throw new Error(`${name} declined to answer this request.`);
  }
  return result.text;
}

// The address is always given, because the SDK would otherwise read it from the environment.
function cloudModel(
  { provider, apiKey, model }: CloudSettings,
  fetchFn: typeof fetch | undefined,
): LanguageModel {
  const options = { apiKey, baseURL: cloudProviders[provider].baseUrl, fetch: fetchFn };
  switch (provider) {
    case 'openai':
      return createOpenAI(options).responses(model);
    case 'anthropic':
      return createAnthropic({ ...options, headers: ANTHROPIC_BROWSER_HEADERS })(model);
  }
}

function failureMessage(settings: CloudSettings, e: unknown): string {
  const { name } = cloudProviders[settings.provider];
  // Chrome reports a failed connection as a plain TypeError, which the SDK passes on as it is.
  if (e instanceof TypeError) return unreachable(settings).message;
  if (!APICallError.isInstance(e)) return `${name} couldn't be used. Try again later.`;
  if (e.statusCode === undefined) return unreachable(settings).message;
  if (e.statusCode < 400) return `${name} sent a reply that couldn't be read. Try again.`;
  return replyProblem(settings, e.statusCode, e.responseBody ?? '').message;
}
