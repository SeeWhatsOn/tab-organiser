import { canAskAgain, type Ai, type AiOptions } from '@tab-organiser/ai/ai-function';

/**
 * Sends a prompt, and sends it once more if the reply can't be read, or if none came and a new
 * request could work. Never more than twice in total. Any other failure isn't retried.
 */
export async function askTwice<T>(
  ai: Ai,
  prompt: string,
  parse: (reply: string) => T,
  options?: AiOptions,
): Promise<T> {
  let secondPrompt = prompt;
  try {
    const reply = await ai(prompt, options);
    try {
      return parse(reply);
    } catch (e: unknown) {
      // Models run at temperature 0, so the same prompt would usually get the same bad reply.
      secondPrompt = `${prompt}\n\nYour last reply could not be used. ${messageOf(e)}`;
    }
  } catch (e: unknown) {
    if (!canAskAgain(e)) throw e;
  }
  return parse(await ai(secondPrompt, options));
}

/** The message of anything thrown. */
export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
