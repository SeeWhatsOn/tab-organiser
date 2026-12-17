// Import the chat model class, not the package's `browserAI` provider. The provider also pulls in
// an embedding feature that downloads a script at runtime, which Chrome extensions must not do.
// `patches/` removes that feature from the build. Recheck the build if you upgrade the package.
import { BrowserAIChatLanguageModel } from '@browser-ai/core';
import { generateText, jsonSchema, NoObjectGeneratedError, Output } from 'ai';
import { chromeLanguageModel, monitorDownload, textOptions } from './chrome-language-model';
import type { SendPrompt } from './time-limit';

/**
 * Sends one prompt to Chrome's built-in Gemini Nano, through the AI SDK, and returns its reply. Chrome
 * makes the reply fit `replySchema`, if there is one.
 */
export async function promptChromeNano(
  prompt: string,
  { replySchema, signal }: Parameters<SendPrompt>[1],
): Promise<string> {
  const chromeModel = chromeLanguageModel();
  if (!chromeModel) {
    // The eval runner looks for this wording to decide whether to open a Chrome window.
    throw new Error('Prompt API is not in this page. Use Chrome 148 or newer.');
  }

  // Temperature and topK are only set where Chrome reports its defaults, and always as a pair.
  const params = chromeModel.params ? await chromeModel.params() : undefined;

  // The provider keeps one session and its chat history, so each prompt gets a new model.
  const model = new BrowserAIChatLanguageModel('text', {
    ...textOptions,
    ...(params ? { temperature: 0, topK: params.defaultTopK } : {}),
    monitor: monitorDownload((percent) => console.log(`model download: ${percent}%`)),
  });

  const availability: string = await model.availability();
  console.log(`model availability: ${availability}`);
  if (availability === 'unavailable') {
    throw new Error('Gemini Nano is unavailable on this device.');
  }

  // The provider has no public way to close a session. Chrome closes it when this signal aborts.
  const session = new AbortController();
  try {
    const { text } = await generateText({
      model,
      prompt,
      maxRetries: 0,
      abortSignal: AbortSignal.any([session.signal, signal]),
      ...(replySchema && { output: Output.object({ schema: jsonSchema(replySchema) }) }),
    });
    return text;
  } catch (e: unknown) {
    // Such as a reply that was cut off. The caller reads replies itself, and can ask again.
    if (NoObjectGeneratedError.isInstance(e) && e.text) return e.text;
    throw e;
  } finally {
    session.abort();
  }
}
