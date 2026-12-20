# Context Debt Radar

**Make missing context visible, measurable and fixable, right inside Jira.**

Teams rarely fail from a lack of tools. They fail because context goes missing:
issues with no description, no owner, no linked documentation, and decisions that
were made in a comment thread and never written down. Context Debt Radar scores that
debt, shows where it piles up, and fixes the worst of it in one click.

Built for Atlassian Codegeist 2026 on Forge.

## What it does

- **Issue panel.** Every Jira issue gets a Context Debt score (0 to 100) with the exact
  reasons behind it and a suggested fix for each.
- **Project radar.** A Jira project page shows the project's average debt, headline
  counts (decisions buried in comments, issues with no linked doc, no owner,
  high-debt issues), what's missing most, and the highest-debt issues.
- **One-click fix.** "Create decision record" creates a Confluence page, quotes the
  comment that contains the decision (with author and date), and links the page back
  to the issue. The score drops straight away.
- **Debt trend.** Each change to the project average is saved, so you can see
  whether debt is going down over time.
- **Rovo agent (optional).** Ask "What should we document first in project KAN?" and
  the Context Debt Agent answers from the same scoring rules. It is read-only.

## How the score works

Each issue starts at 0 and gains debt points for missing context (capped at 100):

| Signal | Points |
| --- | --- |
| No description | 25 |
| Very short description (under 80 characters) | 15 |
| No acceptance criteria (when a description exists) | 10 |
| No linked Confluence page | 25 |
| Linked Confluence page not updated in over 90 days | 15 |
| Decision made in a comment but no linked doc | 20 |
| No assignee (open issues only) | 10 |

Levels: **High** 60 and above, **Medium** 30 to 59, **Low** below 30.

## Install

Use the installation link from the Codegeist submission, or see the Devpost page. It
installs onto Jira and Confluence. The Rovo agent only appears on sites that have Rovo.

## Run it yourself

Prerequisites: Node.js, the Forge CLI, and an Atlassian developer site.

```bash
git clone https://github.com/Kaleeswarab/context-debt-radar.git
cd context-debt-radar
npm install
cd static/main-custom-ui && npm install && npm run build && cd ../..
forge register          # gives the app your own app ID
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
forge install -e development --site <your-site>.atlassian.net --product confluence
```

## Permissions and privacy

- Jira: read issues and users, write issue links and properties, manage project
  properties (to save the trend history).
- Confluence: read spaces and pages, write pages (only when "Create decision record"
  is clicked).
- **No external servers.** The app makes no calls outside Atlassian and stores
  nothing outside the customer's site. See [PRIVACY.md](PRIVACY.md).

## Project layout

- `manifest.yml`: modules, scopes and the Rovo agent
- `static/main-custom-ui/`: React front end for the issue panel and project page
  (scoring, decision records and trend history)
- `src/context-debt-agent.js`: backend actions used by the Rovo agent

## Notes

- The radar scans up to the 20 most recent open issues per project.
- The scoring rules exist twice, in the UI (`scoring.js`) and in the agent
  (`context-debt-agent.js`). Change both together.
- Saving the trend needs the Administer Projects permission.

## Author

Kaleeswaran Nagendran (Independent Developer)