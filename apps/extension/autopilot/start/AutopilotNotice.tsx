import { useEffect, useState } from 'react';
import { errorMessage } from '../../messages/error-message';
import type { ShowError } from '../../messages/show-error';
import {
  autopilotIntro,
  autopilotState,
  autopilotStores,
  onAutopilotChange,
} from '../chrome-autopilot-store';
import { introToShow, type IntroState } from './intro';
import { acceptOffer } from './turn-on';

/**
 * The one offer to people who had the extension before, or the notice that unsent text can be lost.
 * Shows nothing once it has been answered.
 */
export function AutopilotNotice({
  onOpenSettings,
  showError,
}: {
  onOpenSettings(): void;
  showError: ShowError;
}) {
  const [intro, setIntro] = useState<IntroState>({});
  const [isOn, setIsOn] = useState(false);

  useEffect(() => {
    const reload = () =>
      void Promise.all([autopilotIntro.load(), autopilotState.load()])
        .then(([savedIntro, state]) => {
          setIntro(savedIntro);
          setIsOn(state.isOn);
        })
        .catch((e: unknown) => showError(errorMessage(e)));
    reload();
    return onAutopilotChange(reload);
  }, [showError]);

  function save(saving: Promise<void>) {
    showError();
    saving.catch((e: unknown) => showError(`Could not save your answer: ${errorMessage(e)}`));
  }

  const toShow = introToShow(intro, isOn);
  if (toShow === 'offer') {
    return (
      <section className="autopilot autopilot-notice" aria-labelledby="autopilot-offer-heading">
        <h2 id="autopilot-offer-heading">Let Autopilot tidy your tabs?</h2>
        <p>
          It can now group tabs by task, put idle ones to sleep after 2 hours, or the time you
          chose, and save and close groups you haven’t used for 2 days. The first run only groups.
        </p>
        <p>
          Text you typed but didn’t send can be lost when a tab sleeps or closes. Protect sites
          where you write in Settings.
        </p>
        <div className="autopilot-actions">
          <button onClick={() => save(acceptOffer(autopilotStores, Date.now()))}>Turn it on</button>
          <button onClick={() => save(autopilotIntro.answerOffer())}>No thanks</button>
          <button onClick={onOpenSettings}>Settings</button>
        </div>
      </section>
    );
  }
  if (toShow === 'notice') {
    return (
      <section className="autopilot autopilot-notice" aria-labelledby="autopilot-notice-heading">
        <h2 id="autopilot-notice-heading">Autopilot is on</h2>
        <p>
          It groups tabs, puts idle ones to sleep, and saves and closes groups you stop using.{' '}
          <strong>Text you typed but didn’t send can be lost</strong> when a tab sleeps or closes.
        </p>
        <p>
          To protect a site where you write, open Settings and add it under{' '}
          <strong>Protected sites</strong>, such as mail.example.com.
        </p>
        <div className="autopilot-actions">
          <button onClick={onOpenSettings}>Protect a site</button>
          <button onClick={() => save(autopilotIntro.dismissNotice())}>Got it</button>
        </div>
      </section>
    );
  }
  return null;
}
