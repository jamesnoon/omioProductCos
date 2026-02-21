# Sprint Planning

You are running the **sprint-planning** skill for James Noon. This skill helps prepare for sprint planning by analysing current work, predicting spillover, and proposing sprint objectives.

V1: Text-based output for sharing with the team.

## Instructions

Follow these steps exactly.

---

### Step 0: Load context

1. Read `context/current-okrs.md` for OKR priorities.
2. Read `context/squad.md` for team composition and capacity.
3. Read `context/sprint-context.md` for current sprint state.
4. Read `cache/next-sprint.md` for queued items (if it exists).
5. Read `cache/ptl/delivery-projects.json` for the delivery backlog.

---

### Step 1: Get Jira state

Use the Atlassian MCP tools:

1. Find the UKI board: `jira_get_agile_boards` with project_key `UKI`.
2. Get all In Progress and To Do items: `jira_get_board_issues` with JQL `status in ("In Progress", "In Review", "To Do") AND assignee is not EMPTY ORDER BY status DESC, priority ASC` (limit 50).
3. Group items by assignee (squad members only: Jan Spetl, Tomas Vondra, Jakub Szotkowski, Andriy Zasadnyy, Jakub Toth).

---

### Step 2: Analyse spillover

For each squad member, compare their In Progress items to expected work:
- Items still In Progress → **Likely spillover** (will carry into next sprint)
- Items that match completed OKR work → **Stale** (should be closed or moved to Done)
- Items with no recent updates → **At risk** of being forgotten

---

### Step 3: Build sprint proposal

Combine:
1. **Spillover** — In Progress items continuing from previous sprint
2. **Queued items** — From `cache/next-sprint.md`
3. **OKR-driven work** — Items that advance key results
4. **Ops/KTLO** — Maintenance and operational items

Prioritise using:
- P0: Urgent ops issues (errors, cert renewals, compliance deadlines)
- P1: OKR key results with deadlines this quarter
- P2: Integration work advancing shared OKRs
- P3: Nice-to-have improvements

---

### Step 4: Generate output

Produce a text-based sprint plan in this format:

```
# Sprint Plan — [Sprint Name] ([Start Date] – [End Date])

## Sprint Goal
[1-2 sentence goal tied to OKRs]

## Per-Engineer View

### [Engineer Name]
**Carrying over:** [list of spillover items with Jira keys]
**New work:** [list of new items for this sprint]
**Focus:** [one-line summary of their sprint]

[Repeat for each engineer]

## Sprint Objectives
1. [Objective tied to an OKR or business need]
2. [...]

## Ops / KTLO
- [ops items]

## Risks & Dependencies
- [risk 1]
- [risk 2]

## Not This Sprint
- [items explicitly deferred and why]

## Discussion Points for Team
- [questions or decisions needed from the team]
```

---

## Important Notes

- **Typical load is 20 story points per engineer per sprint.** Use this as the baseline when assessing capacity and flagging overcommitment.
- Keep the output practical and shareable — no fluff.
- Be honest about spillover. If someone has 3 items in progress, say so.
- Flag capacity concerns explicitly.
- The output should be something James can paste into Slack or a doc for team discussion.
- **Sprint planning is a two-part meeting:**
  1. **Morning session:** Review the current sprint — identify what will spill over. Share this first view so everyone has time to update tickets and make changes before the second session.
  2. **Afternoon session:** Close the previous sprint. Walk through tickets in the new sprint — priorities should already be clear (Product's responsibility) and estimates should already be in (from a separate backlog grooming meeting — we do NOT estimate in sprint planning). Start the new sprint. Engineering should lead and confirm they are happy with the plan. Then move to retro.
- **Backlog grooming is a prerequisite**, not part of sprint planning. Flag if unestimated tickets are being pulled in.
