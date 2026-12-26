# Tab Overdrive

Chrome extension (Manifest V3) that suggests which tabs to close, group, merge or save for later. AI is Chrome's built-in Gemini Nano (Prompt API) by default. All models go through the Vercel AI SDK. Local servers (Ollama, LM Studio) and cloud providers (OpenAI, Anthropic, with the user's own key) are opt-in.

- **Goal:** an assistant that cleans up after the user, not a tab manager. Check features against "The goal" and its user stories in the README.
- **Name:** users see "Tab Overdrive". The repo and `@tab-organiser/*` packages keep their old name.
- **Spec:** GitHub issue #1. Tickets are its sub-issues (#2 to #15), with native blocked-by links.
- **Epic:** GitHub issue #36 (sessions), with its sub-issues. The earlier epic, #23, is done. Where #1 and a newer issue disagree, follow the newer one.
- **Next:** issue #53. Autopilot is on by default for new users (#59). Next, sorting will learn from saved task cards and the user's feedback. The rules below describe the app today, so keep to them until a ticket changes one.
- **Models (#31):** Clef Flash in Ollama sorts tabs into tasks, through Ollama's `/v1/systemone`. Names and summaries come from a text model through the Vercel AI SDK. Gemini Nano is the default text model, and stands in while a local server isn't ready.

## Stack and commands

WXT + React 19 + TypeScript. Use `bun`, not `npm`, `yarn` or `pnpm`.

```bash
bun run dev       # dev server, opens Chrome
bun run test      # Vitest, runs once
bun run compile   # tsc --noEmit
bun run lint      # oxlint
bun run format    # oxfmt, rewrites files in place (format:check only reports)
bun run build     # production build to apps/extension/.output/chrome-mv3
bun run eval      # score a real model on made-up tab lists, Gemini Nano by default
```

Run `bun run lint`, `bun run compile` and `bun run test` before every commit. Git hooks in `.githooks/` format staged files on commit, and block a push if lint or type checks fail. Don't skip them with `--no-verify`.

## Conventions

- **On-device by default.** Tab titles and URLs go to a cloud provider only after the user picks one and accepts a warning. Never fall back to a cloud provider on its own. The only fallback is Gemini Nano, while a local server isn't ready. Get the AI to use from `findReadyAi` (`apps/extension/ai-provider/ready-ai.ts`), and pass the settings it returns to `createAi`, `unsentSites` and the consent check.
- **Never send an incognito tab to any model.** `suggestTabs` and `sortTasks` leave out tabs with `incognito` set, so always fill it in. Pass `unsentSites(settings, protectedSites)` (`apps/extension/tab-groups/unsent-sites.ts`) with every request, so protected sites stay on this computer.
- **Always pass the AI SDK a provider instance**, never a string model id. String ids go through Vercel's AI Gateway, which is a third party.
- **API keys** belong to the user. Never commit, log or export them. Cloud errors are written in `packages/ai/src/cloud-problem.ts`. Never show or rethrow a provider's own error, because it can repeat the key.
- **Suggest only, except for Autopilot.** Autopilot (`apps/extension/autopilot/`) is on by default for new users. People who had the extension before get one offer (`start/intro.ts`), so never turn it on for them. It may only group, save, park or sleep tabs, and each action must be undoable. A sleeping tab needs no undo button, because clicking it wakes it. Everything else needs a user click, and closing a tab without saving or parking it always does.
- **Autopilot's steps** each have their own setting (`settings/step-settings.ts`, and `sleep/sleep-settings.ts` for sleeping), so never assume one from Autopilot being on. Missing step settings mean parking only, as before #59, but only if Autopilot was already on. Change steps from Settings through `changeSteps` (`start/turn-on.ts`), which handles that and sets up the first run. Their order is `actions` in `autopilot-tabs.ts`: save, group, park, sleep. Saving comes first, so a run never closes a group it has just made. The first run only groups (`start/first-run.ts`). If any setting a run needs can't be read, it must do nothing.
- **Autopilot never asks a model to group.** It uses known tasks, even when the AI isn't ready. `tab-groups/watch-tabs-to-sort.ts` sorts new tabs in the background.
- **Using a model when nobody is looking** (background sorting, summaries) needs `backgroundConsent.isGiven(settings)` (`ai-provider/chrome-background-consent.ts`). It is always given for an AI on this computer. Consent for the full page is not enough.
- **Never park, sleep or close protected tabs:** pinned, playing audio, or on a site the user lists. Close tabs through `closeTabs(tabIds)` in `apps/extension/tab-cleanup/close-and-reopen-tabs.ts`. It checks this again on the live tab, closes nothing if the protected sites can't be read, and records the close for undo. Accept a merge through `closeMergedTabs(merge)`, which first checks that the tab to keep is still on the same page. Park tabs through `parkOpenTabs(tabIds)` in `apps/extension/park-list/park-open-tabs.ts`, which shares that check. It works in the popup and the service worker. Pass `keepActive: true` when nobody clicked. Undo a park with `restoreParkedTabs(parkedUrls)`. Put tabs to sleep only through `sleepOpenTabs(tabIds, now)` in `apps/extension/autopilot/sleep/sleep-open-tabs.ts`, because Chrome itself doesn't refuse pinned tabs or the tab in view.
- **Snoozes are a field on parked tabs** (`snoozedUntil`), not a list of its own. Set them through `parkOpenTabs`. Those tabs never expire. Snoozed tabs open again through `park-list/watch-snoozed-tabs.ts`, which must not depend on Autopilot being on or unpaused.
- **Sessions** live in `apps/extension/sessions/` and never expire. Save open tabs as one through `saveOpenTabsAsSession` in `chrome-sessions.ts`, which closes them with parking's checks (`readTabsToClose` and `closeReadTabs` in `park-list/park-tabs.ts`). Reopening a session never removes it. Autopilot saves a group with `saveOpenGroup` (`autopilot/groups/save-open-groups.ts`), which saves the whole group before any tab closes, and does nothing if one of them must stay open. Each tab is still checked again as it closes. `task` links a session to its task until task cards (#54), so saving a task again updates its session. A focus is a session with `focus` set, and ending it leaves the session saved. Parked tabs moved into sessions once (`move-parked-tabs.ts`). New parks and snoozes stay on the parked list, and so do the single tabs Autopilot parks. Anything that parks or sleeps tabs by itself, or offers to, must first check `isFocusing()` in `focus-mode/focus-tabs.ts`, and wait while a focus is on. Snoozed tabs still open then.
- **A tab's id can change when it goes to sleep.** `tabs.discard` does this in Chrome 158, but not in 159. Read tabs again instead of keeping ids. If you must save an id, follow it in `apps/extension/tab-cleanup/watch-replaced-tabs.ts`, or with `useReplacedTabs` in a page.
- **Read open tabs with `readOpenTabs()`** (`apps/extension/open-tabs/read-open-tabs.ts`) before anything that parks or sleeps them. Chrome's own `lastAccessed` is when a tab came into view, so a tab just left after an hour looks old. This one counts from when the user left it, even if Chrome has restarted since (`last-use-before-restart.ts`).
- **Logic is pure and lives in `packages/suggestions/`.** The app calls `suggestTabs({ tabs, now, staleAfterMs, protectedSites, ai, aiKinds })`. Each AI kind (`merges`, `readLater`) is its own request. The app's groups come from `sortOpenTabs()`, see **Tasks**. The `groups` kind is only used by the evals. The rules (budget, stale, duplicates, protected) live in `checkTabs`, which `suggestTabs` uses too. Don't write them again elsewhere, and act only on its `staleIds`, `parkFirstIds` and `extraIds`. Pass the tab the user is on in `skipTabIds` for automatic actions. Both take plain data in and return plain data out. Before creating a tab group, pass it through `keepGroupable` with fresh tabs. No `browser.*` calls or provider code there. Prompts and parsing are internal. A prompt that lists tabs must use `numberTabs` (`numbered-tabs.ts`), so the model sees 1, 2, 3 and not Chrome's long ids. Eval scoring is exported from `@tab-organiser/suggestions/evals`.
- **Tasks:** `sortTasks` in `packages/suggestions/` sorts tabs. In the app, call `sortOpenTabs()` (`apps/extension/tab-groups/sort-open-tabs.ts`), which works in the popup and the service worker and saves the result, or `readTabsWithTasks()` to read known tasks without a model. Never send a page that has a saved task, an incognito tab, or the name a user gave a tab group. A page saved as fitting no task goes again only with a new page, and five times at most.
- **Long model calls in the service worker need a call to an extension API every 20 seconds,** or Chrome stops the worker after 30. `sortOpenTabs()` does this. Wrap other calls in `keepingAwake` (`tab-groups/sort-open-tabs.ts`).
- **Chrome calls stay thin,** in `apps/extension/entrypoints/` and in the feature folders (files such as `park-open-tabs.ts` and the `watch-*.ts` ones). They read tabs, get an `Ai` function from `packages/ai`, and apply accepted suggestions. Decisions go in a plain function beside them that takes data or a fake.
- **Model calls live in `packages/ai/`.** It knows nothing about tabs. `createAi(settings)` returns the `Ai` function (prompt in, text out), which has a time limit and cancels a request that runs out of it. `askTwice` in `packages/suggestions` makes the only retry of a request, so never add another. A later Autopilot run may ask again for a summary that failed, three times in all (`autopilot/groups/summarize-saved-groups.ts`). Its `replySchema` option only binds Gemini Nano, so say the shape in the prompt too. Every provider goes through the AI SDK, except the decision model: `createDecide` (`packages/ai/src/decide.ts`) calls Ollama's `/v1/systemone` with `fetch`, because the SDK doesn't cover it. Its settings come only from `parseDecisionSettings`, which refuses any address off this computer. `sortTasks` takes it as `decide`. It is offered only names a model gave, never a user's group names, and at most 25 of them. Nano uses `@browser-ai/core`, pinned and patched in `packages/ai/patches/` to remove code that downloads scripts. If you upgrade it, redo the patch and check the build for `mediapipe` and `r2.dev`.
- **Keep `@ai-sdk/openai` and `@ai-sdk/anthropic` on versions that use the same `@ai-sdk/provider-utils` as `ai`,** or the build carries two copies. Upgrade them together.
- **Code that two or more features use** goes in `apps/extension/open-tabs/` (reading open tabs), `saved-values/` (Chrome's storage) or `messages/` (wording). Ask before adding another shared folder.
- **Non-AI features live in the extension,** in feature folders such as `apps/extension/read-later/`. Packages are for the AI parts and the rules for tabs (`checkTabs`).
- **Eval the model with `bun run eval`.** `packages/evals` runs made-up tab lists through `suggestTabs` and `sortTasks`: Nano through the extension's model bridge, other providers straight from Bun. Cloud keys come only from `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`. Never change a case just to make a model pass. Vitest does not call real models.
- **Test at the seams only:** `suggestTabs` (`packages/suggestions/src/suggest-tabs.ts`), `checkTabs` (`packages/suggestions/src/check-tabs.ts`), `replaceTabId` on the output of `suggestTabs`, `sortTasks` (`packages/suggestions/src/sort-tasks.ts`, with `decide` in `sort-tasks-decide.test.ts`), `createDecide` and `parseDecisionSettings` (`packages/ai/src/`), `summarizeTabs` and `keepGroupable` (`packages/suggestions/src/`), the saved tasks and when to sort (`saved-tasks.ts` and `next-sort-time.ts` in `apps/extension/tab-groups/`), consent for background use and the stand-in AI (`background-consent.ts` and `ready-ai.ts` in `apps/extension/ai-provider/`), eval scoring (`score-groups.ts`, `score-labels.ts` and `score-drift.ts` in `packages/suggestions/src/`), `ReadLaterList`, the bookmark copy setting (`apps/extension/read-later/bookmark-copy.ts`), the park list with parking, restoring, expiry and snoozing (`apps/extension/park-list/`), sessions (`session-list.ts`, `search-sessions.ts`, `save-session.ts`, `reopen-session.ts` and `move-parked-tabs.ts` in `apps/extension/sessions/`), focus mode (`focus-sets.ts` and `end-focus.ts` in `apps/extension/focus-mode/`), `LastClose` (`apps/extension/tab-cleanup/last-close.ts`), the saved provider choice (`apps/extension/ai-provider/provider-choice.ts`), the saved tab age in hours (`apps/extension/tab-cleanup/age-threshold.ts`), the saved tab budget (`apps/extension/tab-budget/budget-settings.ts`), the badge and nudge decisions (`budget-badge.ts`, `over-budget-nudge.ts`, `park-shortfall.ts`, `duplicate-catch.ts` and `browser-start.ts` in `apps/extension/tab-budget/`), the open tabs (`last-in-view.ts`, `last-use-before-restart.ts` and `open-tab.ts` in `apps/extension/open-tabs/`), Autopilot's decisions (`autopilot-state.ts`, `pause-end.ts`, `run-autopilot.ts`, `describe-run.ts`, `groups/pick-groups.ts`, `groups/find-grouped-and-saved.ts`, `groups/grouped-before.ts`, `groups/summarize-saved-groups.ts`, `sleep/sleep-settings.ts`, `sleep/pick-tabs-to-sleep.ts`, `sleep/sleep-tabs.ts`, `settings/step-settings.ts`, `settings/save-time.ts`, `settings/load-rules.ts`, `start/intro.ts`, `start/turn-on.ts`, `start/first-run.ts`, `log/activity-log.ts` and `log/undo-run.ts` in `apps/extension/autopilot/`), the weekly recap (`weekly-recap.ts`, `closing-tabs.ts` and `describe-recap.ts` in `apps/extension/weekly-recap/`), and saved-settings parsing, server addresses, local server status, and cloud status and prompts (`packages/ai/src/`). Use fixed timestamps and a fake `ai` function, store, tabs API or `fetch`. The popup and the full page are checked by hand.
- **Popup or full page:** the popup (`entrypoints/popup/`) holds quick actions and never asks a model. Everything else goes on the full page (`entrypoints/overview/`), which can stay open for days: read open tabs through `useOpenTabs`, and never ask the AI again by itself when tabs change. Read tabs to count, sort or suggest through `readOpenTabs` or `useOpenTabs`, which leave out the extension's own pages.
- **The weekly recap counts in one place:** parks and restores in `park-list/park-open-tabs.ts`, the peak in `tab-budget/watch-tab-budget.ts`, and sleeps in `autopilot/sleep/sleep-open-tabs.ts`. Store numbers only, and never let a failed count stop the action.
- **TDD:** write the failing test first, then the minimum code to pass it.
- **Add permissions only when a ticket needs them** (`tabGroups`, `storage`, `bookmarks`, `notifications`, `alarms`).
- **No Claude or Claude Code attribution** in commits or PRs. This is set in `.claude/settings.json`.

## Docs

- **`README.md` is the only documentation file.** It holds how the project works and the decisions behind it. Keep its decisions table current. Don't list tickets or their status in it: that lives in the GitHub issues. Don't add a `docs/` folder, a second README, a glossary file or ADR files.
- **Decisions:** read the "Decisions" table in the README before changing design. If your work contradicts one, say so rather than overriding it. Add a row when a lasting decision is made.
- **Plans, specs and tickets** live in GitHub issues, not in the repo.

## Issue tracker

Issues and specs live as GitHub issues on `SeeWhatsOn/tab-organiser`. Use the `gh` CLI. PRs are not a triage surface. Work from GitHub issues. Tick the acceptance boxes in the issue as work lands. Close an issue only once every box is ticked.

| Task | Command |
|---|---|
| Read a ticket | `gh issue view <n> --json number,title,body,labels,comments` |
| Create a ticket under the spec | `gh issue create --parent 1 --title "..." --body-file <file> --label ready-for-agent` |
| Link a blocker | `gh api --method POST repos/SeeWhatsOn/tab-organiser/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>` |
| Get a blocker's database id | `gh api repos/SeeWhatsOn/tab-organiser/issues/<n> --jq .id` (not the `#number`) |
| Claim a ticket | `gh issue edit <n> --add-assignee @me` |

A ticket is ready to start when every blocker is closed. For `/wayfinder`, the map is an issue labelled `wayfinder:map`, and its child tickets are sub-issues labelled `wayfinder:<type>`.

## Triage labels

| Label | Meaning |
|---|---|
| `needs-triage` | Maintainer needs to evaluate this issue |
| `needs-info` | Waiting on reporter for more information |
| `ready-for-agent` | Fully specified, ready for an agent |
| `ready-for-human` | Needs a person to build it |
| `wontfix` | Will not be actioned |
