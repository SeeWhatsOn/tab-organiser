import type { ModelSettings } from './model-settings';

/** Tidies a typed server address, adding `http://` and `/v1` if missing. Undefined if unusable. */
export function parseServerAddress(typed: string): string | undefined {
  const text = typed.trim();
  const withScheme = text.includes('://') ? text : `http://${text}`;
  if (!URL.canParse(withScheme)) return undefined;
  const url = new URL(withScheme);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (url.username || url.password) return undefined;
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${path || '/v1'}`;
}

/** Whether tab titles and URLs stay on this computer. If false, warn before saving the choice. */
export function staysOnThisComputer(settings: ModelSettings): boolean {
  switch (settings.provider) {
    case 'chrome-nano':
      return true;
    case 'local-server':
      return isLoopback(settings.baseUrl) && !isOllamaCloudModel(settings.model);
  }
}

// Other machines on the home network count as leaving this computer.
function isLoopback(address: string): boolean {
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
