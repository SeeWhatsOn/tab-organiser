import path from 'node:path';
import { parseArgs } from 'node:util';
import { createAi, listLocalModels, parseServerAddress } from '@tab-organiser/ai';
import type { Ai, ModelSettings } from '@tab-organiser/ai';
import { withModel } from './chrome-prompt';

const REPO_DIR = path.resolve(import.meta.dir, '../../..');
const EXTENSION_DIR = path.join(REPO_DIR, 'apps/extension/.output/chrome-mv3');
const OLLAMA_ADDRESS = 'http://localhost:11434/v1';

/** Reads the provider and model from the command line. Gemini Nano if nothing is given. */
export async function chooseModel(args: string[]): Promise<ModelSettings> {
  const { values } = parseArgs({
    args,
    options: {
      provider: { type: 'string', default: 'chrome-nano' },
      model: { type: 'string' },
      url: { type: 'string' },
    },
  });
  switch (values.provider) {
    case 'chrome-nano':
      if (values.model || values.url) {
        throw new Error('--model and --url need --provider local-server.');
      }
      return { provider: 'chrome-nano' };
    case 'local-server':
      return chooseLocalModel(values.url ?? OLLAMA_ADDRESS, values.model);
    // Cloud providers go here: return their settings, with the key from an environment variable.
    // Never print the key.
    default:
      throw new Error(`Unknown provider "${values.provider}". Use chrome-nano or local-server.`);
  }
}

/** The model's name for the results. */
export function modelName(settings: ModelSettings): string {
  return settings.provider === 'chrome-nano' ? 'Gemini Nano' : settings.model;
}

/** Connects to the model, then runs `run` with it. Only Gemini Nano needs Chrome. */
export async function withChosenModel(
  settings: ModelSettings,
  run: (ai: Ai) => Promise<void>,
): Promise<void> {
  if (settings.provider !== 'chrome-nano') return run(createAi(settings));
  await buildExtension();
  await withModel(EXTENSION_DIR, run);
}

// LM Studio answers with another model if it doesn't have the one asked for, so check the list.
async function chooseLocalModel(
  address: string,
  model: string | undefined,
): Promise<ModelSettings> {
  const baseUrl = parseServerAddress(address);
  if (!baseUrl) throw new Error(`"${address}" isn't a server address.`);
  // The second argument is only for messages about blocked extensions, which can't happen here.
  const found = await listLocalModels(baseUrl, 'this script');
  if ('problem' in found) throw new Error(found.problem.message);
  if (!model || !found.models.includes(model)) {
    const problem = model ? `${baseUrl} doesn't have "${model}".` : 'Add --model <name>.';
    throw new Error(`${problem} It offers: ${found.models.join(', ') || 'no models'}.`);
  }
  return { provider: 'local-server', baseUrl, model };
}

async function buildExtension(): Promise<void> {
  console.log('Building the extension...');
  const build = Bun.spawn(['bun', 'run', 'build'], {
    cwd: REPO_DIR,
    stdout: 'ignore',
    stderr: 'inherit',
  });
  if ((await build.exited) !== 0) throw new Error('The extension build failed.');
}
