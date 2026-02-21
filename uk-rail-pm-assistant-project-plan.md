# UK Rail PM Assistant — Project Plan

## Overview

A Claude Code-based personal assistant platform for a Senior Product Manager specialising in the UK Rail market for Omio (omio.com). The assistant is intended to provide a unified command centre dashboard, and supports workflows for OKR management, sprint management, stakeholder management, and sustainable delivery of business value.

---

## Background & Motivation

### The business

Omio connects directly to transport providers across multiple modes of transport and geographies, aggigates reulsts and provides a unified retail experiance for consumers. The business also connects to external data sources to understand the market, demographics, disruption, weather and more in order to leverage its inventory to maximum possible effect. The business wishes to expand its inventory accross the world. Some feel the business has too generalised an approach to product market fit, due to its desire to unify inventory from such a diverse range of providers and locations. The opinion of the Product Manager using this personal assistant is that our technology should morph to match the customer, demographic and transport mode rather than force the customer to adapt to our retail experiance.

Omio does have impressive inventory but it is a comparitively small player vs some of the larger players in the market. The main competitor front of mind is Trainline.com. The user of this skill used to work at Trainline.com and has a deep understanding of the UK Rail market and the challenges faced by the business.

### The Problem

As the most expert person in the UK Rail market within the organisation, demand for output is high. However, the combination of deep domain expertise and broad PM responsibilities creates a tension between quality and speed. The volume of context-switching across tools, data sources, and stakeholder needs makes it difficult to deliver high-quality output at the pace expected. The user has expertise in data science, commercial, product as well as being an ex-engineer. This is part of the problem as his skills mean he is pulled into a lot of threads.

### The Goal

Build a Claude-powered assistant that amplifies expertise rather than replaces it — handling synthesis, formatting, tracking, and visualisation so that focus can remain on high-judgment work. This supports the career trajectory from Senior PM to Principal PM by enabling higher-quality, higher-leverage output.

### Design Principles

- **You are the orchestrator** — no AI agent deciding which AI agent to call. Claude executes well-structured tools, skills, and workflows on demand.
- **Skill-based architecture over sub-agents** — sub-agents add latency, cost, and complexity. Instead, use reusable workflow templates (skills) with rich context.
- **Single command centre for personal use** — one application with multiple views on a second screen, rather than switching between separate apps.
- **Separate outward-facing apps** — deliverables for others (e.g. weekly presentation reports) are standalone applications with their own design and layout.

---

## Architecture

### Approach

A **skill-based Claude Code project** with **connected data sources** and **web applications**. No orchestration agent or sub-agents. The user interacts with Claude Code in the terminal for ad-hoc tasks and workflows, and uses web applications for persistent dashboards and visualisations.

### Project Structure

```
uk-rail-pm-assistant/
├── CLAUDE.md                    # Master context: role, domain, priorities, OKRs
├── context/
│   ├── role-profile.md          # PM role, aspirations, strengths
│   ├── domain-knowledge.md      # UK Rail market expertise, key concepts
│   ├── stakeholder-map.md       # Key stakeholders, interests, preferences
│   ├── current-okrs.md          # Team OKRs (source of truth)
│   └── sprint-context.md        # Current sprint goals, blockers, decisions
├── connectors/
│   ├── atlassian/               # Jira + Confluence (single MCP server)
│   ├── notion/                  # Sync planning data
│   ├── bigquery/                # Query Looker/BQ datasets
│   ├── google-drive/            # Access Docs, Sheets, Drive files
│   ├── google-cloud-storage/    # Access GCS buckets and objects
│   ├── google-workspace/        # Gmail, Calendar integration
│   ├── slack/                   # Channel summaries, thread context
│   └── deepnote/                # Pull notebooks and analysis outputs
├── skills/
│   ├── weekly-update/           # Generate weekly status reports
│   ├── sprint-planning/         # Sprint prep and review workflows
│   ├── stakeholder-brief/       # Generate tailored briefings
│   ├── okr-review/              # OKR progress analysis
│   └── data-analysis/           # Rail domain data analysis patterns
├── apps/
│   ├── command-centre/          # Personal daily dashboard (single app, multiple views)
│   │   ├── src/
│   │   │   ├── App.jsx
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.jsx
│   │   │   │   ├── TopBar.jsx
│   │   │   │   └── Layout.jsx
│   │   │   ├── views/
│   │   │   │   ├── DashboardHome.jsx
│   │   │   │   ├── OKRTracker.jsx
│   │   │   │   ├── SprintView.jsx
│   │   │   │   ├── StakeholderHub.jsx
│   │   │   │   ├── DataInsights.jsx
│   │   │   │   └── PlanningBoard.jsx
│   │   │   ├── components/
│   │   │   │   ├── ProgressBar.jsx
│   │   │   │   ├── StatusCard.jsx
│   │   │   │   ├── MetricTile.jsx
│   │   │   │   └── ...
│   │   │   └── data/
│   │   └── package.json
│   └── weekly-report/           # Outward-facing presentation for stakeholders
│       ├── src/
│       └── package.json
└── templates/
    ├── status-update.md
    ├── sprint-review.md
    ├── stakeholder-email.md
    └── decision-log.md
```

---

## Context Files

The `context/` directory provides Claude with persistent knowledge about the user, their role, and their current priorities. These files are referenced by Claude Code to ground all interactions.

| File | Purpose |
|------|---------|
| `CLAUDE.md` | Master context file — role summary, current priorities, key instructions for Claude |
| `role-profile.md` | PM role definition, career aspirations (Senior → Principal), strengths and growth areas |
| `domain-knowledge.md` | UK Rail market expertise — key concepts, terminology, industry structure, regulatory landscape |
| `stakeholder-map.md` | Key stakeholders, their interests, communication preferences, and relationship status |
| `current-okrs.md` | Team's current OKRs with key results, targets, and progress — the operational source of truth |
| `sprint-context.md` | Active sprint goals, in-flight work, blockers, and upcoming decisions |

---

## Connectors

Data source integrations that Claude Code can call to pull live information.

| Connector | Purpose | Key Data |
|-----------|---------|----------|
| **Jira** | Delivery tracking | Epics, stories, sprint data, burndown, velocity |
| **Confluence** | Documentation | Pages, spaces, content for briefings and context |
| **Notion** | Planning & knowledge | Databases, pages, planning boards |
| **BigQuery** | Analytics & metrics | Looker datasets, UK Rail domain metrics, KPIs |
| **Google Drive** | File access | Docs, Sheets, presentations, shared files |
| **Google Cloud Storage** | Object storage | GCS buckets, data files, exports |
| **Google Workspace** | Communication | Gmail, Calendar events and scheduling |
| **Slack** | Team communication | Channel messages, threads, summaries |
| **Deepnote** | Data science | Notebooks, analysis outputs, visualisations |

---

## Command Centre Application

A single React-based web application for daily use on a second screen. Provides multiple views accessible via a sidebar.

### Views

#### 🏠 Home — Daily Briefing
The morning overview. Today's priorities, blockers needing attention, upcoming meetings, and alerts (e.g. "KR3 is off-track", "Sprint velocity dropping"). Answers the question: "What do I need to know right now?"

#### 🎯 OKRs — Objective & Key Result Tracker
Team objectives with key results, progress bars, confidence ratings, and links to the Jira work and BigQuery metrics driving each one. Drill down into any KR to see contributing work and data.

#### 🏃 Sprint — Sprint Health & Delivery
Current sprint status pulled from Jira — story progress, burndown/velocity charts, blockers, and upcoming ceremonies.

#### 👥 Stakeholders — Relationship Management
Stakeholder map with recent interactions, pending actions, engagement history, and communication preferences. Helps maintain relationships proactively.

#### 📊 Data & Insights — Metrics Dashboard
BigQuery/Looker metrics tailored to the UK Rail domain. The key numbers without context-switching to Looker.

#### 🗺️ Planning — Roadmap & Dependencies
Roadmap view, dependency tracking, key decisions log. The bigger picture beyond the current sprint.

---

## Weekly Report Application

A separate, outward-facing presentation-style application designed for stakeholders. Different layout and level of detail from the command centre. Generated via the `weekly-update` skill and served as an interactive HTML presentation.

---

## Skills (Workflow Templates)

Reusable workflows that Claude Code executes on request.

| Skill | Trigger Examples | Output |
|-------|-----------------|--------|
| **weekly-update** | "Prepare the weekly update" | Interactive HTML presentation with KPIs, project status, roadmap |
| **sprint-planning** | "Help me plan the next sprint" | Sprint goals, story selection, capacity analysis |
| **stakeholder-brief** | "Prepare a briefing for the DfT meeting" | Tailored briefing document with relevant data and talking points |
| **okr-review** | "How are we tracking against OKR 2?" | Progress analysis with data from Jira and BigQuery |
| **data-analysis** | "Analyse booking trends for Q1" | Data analysis with charts and insights from BigQuery/Deepnote |

---

## Technology Stack

| Component | Technology |
|-----------|-----------|
| Terminal interface | Claude Code |
| Command centre app | React (single-page app with routing) |
| Weekly report app | HTML/JS (presentation-style) |
| Data connectors | MCP servers / Python scripts / API clients |
| Data layer | BigQuery (primary), Jira API, Notion API, Google APIs |
| Hosting (local) | Local dev server on second screen |

---

## Build Phases

### Phase 1: Foundation & OKR Dashboard
- Set up project structure and CLAUDE.md
- Create context files (role, domain, OKRs, stakeholders)
- Build command centre app shell with sidebar navigation
- Implement OKR Tracker view with manual data entry
- Connect Jira connector for delivery-linked key results
- Connect BigQuery connector for metric-linked key results

### Phase 2: Sprint & Delivery
- Implement Sprint View in command centre
- Build Jira connector for full sprint data
- Add burndown/velocity visualisations
- Implement Home view (daily briefing)

### Phase 3: Stakeholders & Communication
- Implement Stakeholder Hub view
- Build Slack connector for channel context
- Build Google Workspace connector for calendar/email
- Create stakeholder-brief skill

### Phase 4: Data & Insights
- Implement Data & Insights view
- Expand BigQuery connector for domain-specific queries
- Connect Deepnote for analysis outputs
- Create data-analysis skill

### Phase 5: Planning & Weekly Report
- Implement Planning Board view
- Build weekly-report application
- Create weekly-update skill
- Connect all data sources for automated reporting

### Phase 6: Refinement
- Command centre Home view aggregation across all views
- Cross-view linking (click a KR → see related Jira stories → see sprint impact)
- Notification and alert system
- Performance optimisation

---

## Open Questions

- What is the structure and scale of the team's OKRs? (number of objectives, key results)
- What does the company's formal OKR system look like, and how does this dashboard complement it?
- What specific UK Rail domain data sources are available via BigQuery/Looker?
- Are there authentication or access constraints for any of the connectors?
- What is the preferred hosting approach — purely local, or accessible from multiple devices?

---

*Document created: 14 February 2026*
*Status: Initial planning — awaiting confirmation to begin Phase 1*
