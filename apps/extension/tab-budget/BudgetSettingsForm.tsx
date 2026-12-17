import { useState, type FormEvent } from 'react';
import {
  MAX_TABS,
  MAX_TOPICS,
  MIN_TABS,
  MIN_TOPICS,
  parseSiteLines,
  type BudgetSettings,
} from './budget-settings';
import './tab-budget.css';

/** Lets the user set the most tabs and topics to keep open, and the sites to leave alone. */
export function BudgetSettingsForm({
  settings,
  onSave,
}: {
  settings: BudgetSettings;
  /** Resolves to whether the settings were saved. */
  onSave(settings: BudgetSettings): Promise<boolean>;
}) {
  const [maxTabs, setMaxTabs] = useState(String(settings.maxTabs));
  const [maxTopics, setMaxTopics] = useState(String(settings.maxTopics));
  const [siteText, setSiteText] = useState(settings.protectedSites.join('\n'));
  const [nudges, setNudges] = useState(settings.nudges);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(undefined);
    const { sites, unreadable } = parseSiteLines(siteText);
    if (unreadable.length > 0) {
      setMessage(`Not saved. These are not site addresses: ${unreadable.join(', ')}`);
      return;
    }
    const numbers = { maxTabs: Number(maxTabs), maxTopics: Number(maxTopics) };
    if (await onSave({ ...numbers, protectedSites: sites, nudges })) {
      setSiteText(sites.join('\n'));
      setMessage('Saved.');
    }
  }

  return (
    <form className="budget-settings" onSubmit={submit}>
      <h2>Tab budget</h2>
      <label>
        Most tabs to keep open
        <input
          type="number"
          required
          min={MIN_TABS}
          max={MAX_TABS}
          value={maxTabs}
          onChange={(event) => setMaxTabs(event.target.value)}
        />
      </label>
      <label>
        Most topics to keep open
        <input
          type="number"
          required
          min={MIN_TOPICS}
          max={MAX_TOPICS}
          value={maxTopics}
          aria-describedby="max-topics-help"
          onChange={(event) => setMaxTopics(event.target.value)}
        />
      </label>
      <small id="max-topics-help">
        Your named tab groups count as topics, and so do the topics the AI finds.
      </small>
      <label>
        Protected sites, one per line
        <textarea
          rows={4}
          placeholder="mail.google.com"
          aria-describedby="protected-sites-help"
          value={siteText}
          onChange={(event) => setSiteText(event.target.value)}
        />
      </label>
      <small id="protected-sites-help">
        Tabs on these sites are never suggested for closing. Subdomains are included.
      </small>
      <label className="nudges-setting">
        <input
          type="checkbox"
          checked={nudges}
          aria-describedby="nudges-help"
          onChange={(event) => setNudges(event.target.checked)}
        />
        Show nudges
      </label>
      <small id="nudges-help">
        Notifications when you go over your budget or open a page that is already open. The icon
        keeps showing your tab count either way.
      </small>
      <button type="submit">Save</button>
      <p role="status">{message}</p>
    </form>
  );
}
