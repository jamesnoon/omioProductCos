# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

UK Rail PM Assistant — a Claude Code-based productivity platform for a Senior Product Manager at Omio specialising in UK Rail. The assistant amplifies expertise rather than replacing it, handling synthesis, formatting, tracking, and visualisation.

## Core Design Principles

- **User is the orchestrator** — Claude executes tools on demand; no autonomous agent-to-agent decisions
- **Skill-based architecture** — reusable workflow templates over sub-agents (reduces latency, cost, complexity)
- **Single command centre** — one React app with multiple views for personal use on a second screen
- **Separate outward-facing apps** — standalone applications for stakeholder deliverables

## Project Structure

```
uk-rail-pm-assistant/
├── CLAUDE.md                    # This file
├── .env.example                 # Environment variable template
├── .gitignore                   # Ignores .env, node_modules/
├── context/                     # Persistent context files
│   ├── role-profile.md          # PM role, career aspirations
│   ├── domain-knowledge.md      # UK Rail market expertise
│   ├── stakeholder-map.md       # Key stakeholders and preferences
│   ├── current-okrs.md          # Team OKRs (source of truth)
│   ├── sprint-context.md        # Current sprint goals, blockers
│   └── squad.md                 # UK Coverage squad composition, capacity
├── connectors/                  # Data source integrations (MCP servers)
│   ├── atlassian/               # Jira + Confluence (single MCP server)
│   ├── notion/                  # Planning data
│   ├── bigquery/                # Analytics, Looker datasets
│   ├── google-drive/            # Docs, Sheets, presentations
│   ├── google-cloud-storage/    # GCS buckets, data files
│   ├── google-workspace/        # Gmail, Calendar
│   ├── slack/                   # Channel summaries
│   └── deepnote/                # Notebooks, analysis outputs (deferred)
├── skills/                      # Workflow templates
│   ├── weekly-update/           # Weekly status reports
│   ├── sprint-planning/         # Sprint prep and review
│   ├── stakeholder-brief/       # Tailored briefings
│   ├── okr-review/              # OKR progress analysis
│   ├── data-analysis/           # Rail domain data analysis
│   └── consult-personal-pa/     # Personal PA consultation briefs
├── apps/
│   ├── command-centre/          # Personal dashboard (React SPA)
│   └── weekly-report/           # Stakeholder presentation
└── templates/                   # Reusable document templates
```

## Technology Stack

| Component | Technology |
|-----------|-----------|
| Terminal interface | Claude Code |
| Command centre | React SPA |
| Weekly report | HTML/JS presentation |
| Data connectors | MCP servers, Python scripts, API clients |
| Data layer | BigQuery, Jira API, Notion API, Google APIs |

## Connector Configuration

All connectors run as MCP servers. Credentials are stored in `.env` (git-ignored). See `.env.example` for the template and each connector's `README.md` for detailed setup.

| Connector | MCP Server | Auth |
|-----------|------------|------|
| Jira + Confluence | Atlassian Rovo MCP / `mcp-atlassian` | OAuth 2.1 / API token |
| Notion | `@notionhq/notion-mcp-server` | Integration token |
| BigQuery | `mcp-bigquery-server` | GCP service account |
| Google Drive | `mcp-google-drive` | GCP OAuth 2.0 |
| Google Cloud Storage | `mcp-server-gcs` | GCP service account |
| Google Workspace | `google-workspace-mcp` | GCP OAuth 2.0 |
| Slack | `@anthropic/mcp-slack` | Bot token |
| Deepnote | Custom Python (Phase 4) | API key |

## Common Commands

Once apps are implemented:

```bash
# Command centre app
cd apps/command-centre
npm install
npm start           # Run locally on second screen
npm run build       # Production build

# Weekly report app
cd apps/weekly-report
npm install
npm start
```

## Skills Reference

| Skill | Trigger | Purpose |
|-------|---------|---------|
| `weekly-update` | "Prepare the weekly update" | HTML presentation with KPIs, project status |
| `sprint-planning` | "Help me plan the next sprint" | Sprint goals, story selection, capacity |
| `stakeholder-brief` | "Prepare a briefing for [stakeholder]" | Tailored briefing with data and talking points |
| `okr-review` | "How are we tracking against OKR X?" | Progress analysis with Jira/BigQuery data |
| `data-analysis` | "Analyse [topic] trends" | Charts and insights from BigQuery/Deepnote |
| `consult-personal-pa` | "Consult PA on...", "Get PA view on..." | Structured JSON brief for personal PA consultation |

## Working Principle: OKR Focus

All work — James's and the team's — should be constrained to OKRs wherever possible. OKRs in `context/current-okrs.md` are the north star for prioritisation.

When triaging emails, Slack messages, meeting requests, or new work items:
- **Check OKR alignment first.** If a request doesn't map to a current OKR element, flag it: "This doesn't appear to link to any current OKR. Do you want to proceed, deprioritise, or delegate?"
- **Protect time.** Work that falls outside OKRs is a distraction unless explicitly accepted. Err on the side of pushing back or deferring non-OKR work.
- **Apply to the team too.** When reviewing sprint backlogs, delivery projects, or task assignments, flag items without OKR links. Every sprint item should trace back to an OKR element.
- **Acceptable exceptions:** Urgent operational incidents, regulatory deadlines not yet captured as OKRs, and explicit decisions to invest time outside OKRs. These should be noted as such.

## Domain Context

- **Business**: Omio — multi-modal transport booking platform
- **Focus**: UK Rail market
- **Competitor context**: User previously worked at Trainline.com with deep market knowledge
- **Key stakeholders**: Internal team, DfT (Department for Transport), transport operators, executives

## Command Centre Views

1. **Home** — Daily briefing, priorities, blockers, alerts
2. **OKRs** — Objectives, key results, progress tracking
3. **Sprint** — Sprint health, burndown, velocity
4. **Stakeholders** — Relationship management, interactions
5. **Data & Insights** — UK Rail metrics dashboard
6. **Planning** — Roadmap, dependencies, decision log

## Current Status

Project is in planning phase. See `uk-rail-pm-assistant-project-plan.md` for the full plan and build phases.
