import { readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  buildGroupPrompt,
  parseGroupSuggestions,
  scoreGroupSuggestions,
  type GroupExpectation,
} from '@tab-organiser/suggestions/evals';
import type { TabSnapshot } from '@tab-organiser/suggestions';
import { withModel } from './chrome-prompt';

interface EvalCase {
  name: string;
  tabs: TabSnapshot[];
  expect: GroupExpectation[];
}

const extensionDir = path.resolve(import.meta.dir, '../../../apps/extension/.output/chrome-mv3');
const casesDir = path.resolve(import.meta.dir, '../cases');

const caseFiles = (await readdir(casesDir)).filter((file) => file.endsWith('.json')).toSorted();
const cases: EvalCase[] = [];
for (const file of caseFiles) {
  cases.push(JSON.parse(await Bun.file(path.join(casesDir, file)).text()) as EvalCase);
}

let failed = 0;
await withModel(extensionDir, async (model) => {
  for (const evalCase of cases) {
    console.log(`\n# ${evalCase.name}`);
    let text: string;
    try {
      text = await model(buildGroupPrompt(evalCase.tabs));
    } catch (error) {
      failed += 1;
      console.error(error instanceof Error ? error.message : String(error));
      continue;
    }
    console.log(text);
    try {
      const groups = parseGroupSuggestions(text, evalCase.tabs);
      const score = scoreGroupSuggestions(groups, evalCase.expect);
      console.log(JSON.stringify({ groups, score }, null, 2));
      if (score.matched !== score.total) failed += 1;
    } catch (error) {
      failed += 1;
      console.error(error instanceof Error ? error.message : String(error));
    }
  }
});

if (failed > 0) process.exitCode = 1;
