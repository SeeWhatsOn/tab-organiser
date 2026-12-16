import type { CloudProvider } from './model-settings';

type CloudModel = { id: string; name: string; detail: string };

/** What the app needs to know about one cloud provider. */
export type CloudProviderInfo = {
  name: string;
  /** The only address the provider's requests go to. */
  baseUrl: string;
  /** Where the user creates keys. */
  keysUrl: string;
  /** Where the user adds credit and changes spending limits. */
  billingUrl: string;
  models: CloudModel[];
};

/** The cloud providers on offer. Model names were checked in their docs on 2026-12-16. */
export const cloudProviders: Record<CloudProvider, CloudProviderInfo> = {
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keysUrl: 'https://platform.openai.com/api-keys',
    billingUrl: 'https://platform.openai.com/settings/organization/billing',
    models: [
      { id: 'gpt-6-luna', name: 'GPT-6 Luna', detail: 'lowest cost' },
      { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', detail: 'fast' },
      { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', detail: 'balanced' },
      { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', detail: 'most capable, highest cost' },
    ],
  },
  anthropic: {
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    keysUrl: 'https://platform.claude.com/keys/api-keys',
    billingUrl: 'https://platform.claude.com/spending/billing',
    models: [
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', detail: 'fastest, lowest cost' },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', detail: 'fast' },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', detail: 'more capable' },
      { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', detail: 'most capable, highest cost' },
    ],
  },
};

/** Anthropic refuses requests from a browser without this, because a key there can be stolen. */
export const ANTHROPIC_BROWSER_HEADERS = { 'anthropic-dangerous-direct-browser-access': 'true' };
