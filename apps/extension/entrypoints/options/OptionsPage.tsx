import { useState } from 'react';
import { cloudProviders, type ModelSettings } from '@tab-organiser/ai';
import { DecisionModelFields } from '../../ai-provider/DecisionModelFields';
import { ProviderForm } from '../../ai-provider/ProviderForm';
import { useProviderChoice } from '../../ai-provider/use-provider-choice';
import { AiSetupMessage } from '../../ai-status/AiSetupMessage';
import { useModelStatus } from '../../ai-status/use-model-status';
import { AutopilotSettings } from '../../autopilot/settings/AutopilotSettings';
import { ParkSettings } from '../../park-list/ParkSettings';
import { BudgetSettingsForm } from '../../tab-budget/BudgetSettingsForm';
import { useBudgetSettings } from '../../tab-budget/use-budget-settings';
import { AnswerSettings } from '../../task-answers/AnswerSettings';
import { TaskSettings } from '../../tab-groups/TaskSettings';
import { WeeklyRecapSetting } from '../../weekly-recap/WeeklyRecapSetting';
import './options.css';

/** The settings page: pick an AI provider, see whether it works, and set the tab budget. */
export function OptionsPage() {
  const [error, setError] = useState<string>();
  const { settings, save } = useProviderChoice(setError);
  const { settingsToEdit, saveBudgetSettings } = useBudgetSettings(setError);
  const setup = useModelStatus(settings, setError);

  return (
    <main>
      <h1>Settings</h1>
      {error && <p role="alert">{error}</p>}
      {settings && (
        <>
          <ProviderForm settings={settings} onSave={save} />
          <h2>In use now</h2>
          <p>{describe(settings)}</p>
          {setup.status?.state === 'ready' && <p role="status">Ready to use.</p>}
          <AiSetupMessage setup={setup} />
        </>
      )}
      <DecisionModelFields showError={setError} />
      {settingsToEdit && (
        <BudgetSettingsForm settings={settingsToEdit} onSave={saveBudgetSettings} />
      )}
      <TaskSettings showError={setError} />
      <AnswerSettings showError={setError} />
      <AutopilotSettings showError={setError} />
      <ParkSettings showError={setError} />
      <WeeklyRecapSetting showError={setError} />
    </main>
  );
}

function describe(settings: ModelSettings): string {
  switch (settings.provider) {
    case 'chrome-nano':
      return "Chrome's built-in AI (Gemini Nano)";
    case 'local-server':
      return `${settings.model} at ${settings.baseUrl}`;
    case 'openai':
    case 'anthropic':
      return `${settings.model} from ${cloudProviders[settings.provider].name}`;
  }
}
