import { cloudProviders } from './cloud-providers';
import type { ModelSettings } from './model-settings';

/** Tidies a typed server address, adding `http://` and `/v1` if missing. Undefined if unusable. */
export function parseServerAddress(typed: string): string | undefined {
  const text = typed.trim();
  const withScheme = text.includes('://') ? text : `http://${text}`;
  if (!URL.canParse(withScheme)) return undefined;
  const url = new URL(withScheme);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (url.username || url.password) return undefined;
  // Chrome would read `*` as a wildcard and ask for access to every matching site.
  if (url.hostname.includes('*')) return undefined;
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${path || '/v1'}`;
}

/** Whether tab titles and URLs stay on this computer. If false, warn before saving the choice. */
export function staysOnThisComputer(settings: ModelSettings): boolean {
  switch (settings.provider) {
    case 'chrome-nano':
      return true;
    case 'local-server':
      return isOnThisComputer(settings.baseUrl) && !isOllamaCloudModel(settings.model);
    case 'openai':
    case 'anthropic':
      return false;
  }
}

/** The address a choice sends prompts to. Undefined for the built-in model, which needs none. */
export function modelServerAddress(settings: ModelSettings): string | undefined {
  switch (settings.provider) {
    case 'chrome-nano':
      return undefined;
    case 'local-server':
      return settings.baseUrl;
    case 'openai':
    case 'anthropic':
      return cloudProviders[settings.provider].baseUrl;
  }
}

/** Whether a server address is this computer. Others on the home network don't count. */
export function isOnThisComputer(address: string): boolean {
  if (!URL.canParse(address)) return false;
  // `URL` has already lower-cased the name and put IP addresses in their standard form.
  const { hostname } = new URL(address);
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '[::1]' ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname)
  );
}

// A local Ollama passes prompts for these models on to ollama.com.
function isOllamaCloudModel(model: string): boolean {
  return /[:-]cloud$/.test(model);
}

/** Whether an address is Ollama's, going by the port it uses unless the user changed it. */
export function isOllama(address: string): boolean {
  return URL.canParse(address) && new URL(address).port === '11434';
}
