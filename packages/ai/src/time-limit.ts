import { noAnswer, type Ai, type AiOptions } from './ai-function';
import type { ModelSettings } from './model-settings';

/** Sends a prompt to one provider. Aborting the signal cancels the request. */
export type SendPrompt = (
  prompt: string,
  options: AiOptions & { signal: AbortSignal },
) => Promise<string>;

/** Gemini Nano sometimes never answers, and a new request can work. */
const NANO_LIMIT = { waitMs: 60_000, mayRetry: true };
/** Other models can be slow, and asking again can cost money. */
const OTHER_LIMIT = { waitMs: 5 * 60_000, mayRetry: false };

/** Gives up on a reply that takes too long, and cancels the request. */
export function withTimeLimit(send: SendPrompt, provider: ModelSettings['provider']): Ai {
  const { waitMs, mayRetry } = provider === 'chrome-nano' ? NANO_LIMIT : OTHER_LIMIT;
  return async (prompt, options) => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Not only the abort, because a stalled request may not react to it.
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(noAnswer({ mayRetry }));
        request.abort();
      }, waitMs);
    });
    try {
      return await Promise.race([send(prompt, { ...options, signal: request.signal }), limit]);
    } finally {
      clearTimeout(timer);
    }
  };
}
