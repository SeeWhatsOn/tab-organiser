## Docs

- **`README.md` is the only documentation file.** It holds how the project works and the decisions behind it. Don't add a `docs/` folder, a second README, a glossary file or ADR files.
- **Decisions:** read the "Decisions" table in the README before changing design. If your work contradicts one, say so rather than overriding it. Add a row when a lasting decision is made.
- **Plans, specs and tickets** live in GitHub issues, not in the repo.

## Issue tracker

Issues and specs live as GitHub issues on `SeeWhatsOn/tab-organiser`. Use the `gh` CLI. PRs are not a triage surface.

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
