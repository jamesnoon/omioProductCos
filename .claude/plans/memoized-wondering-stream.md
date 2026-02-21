# Plan: Backlog Page for Command Centre

## Context

James wants a new `#/backlog` page in the command centre that visualises the Jira backlog (non-sprint, non-done items from the UKI project). The data already exists at `data/ptl-team/backlog.json` with a route configured in `data.js`. The page should surface key health metrics and support grouping by label dimension (provider, work type, OKR, carrier).

## Data

Source: `ProductCOS.data.load('backlog')` — already mapped to `data/ptl-team/backlog.json`.

Each item has: `key`, `summary`, `status`, `statusCategory`, `assignee`, `storyPoints`, `priority`, `labels`, `epicKey`, `epicSummary`, `created`, `updated`. Labels use a 4-dimension taxonomy: `provider-*`, `carrier-*`, `cap-*` (work type), `OKR-OM-*`.

Also loads: `ProductCOS.data.load('epics')` for epic context.

## Key Metrics (stat cards)

| Metric | Computation |
|--------|------------|
| Total Items | Count of all backlog items |
| Estimated | Items with storyPoints > 0 |
| Unestimated | Items with null/0 storyPoints (warn if >10 per settings) |
| Total SP | Sum of all storyPoints |
| Stale (>30d) | Items where `updated` is >30 days ago |
| Avg Age | Average days since `created` across all items items |

## Page Layout

```
[Page Header: "Backlog" + subtitle with item count and last-pull timestamp]

[Stat cards row: Total | Estimated | Unestimated | Total SP | Stale | Avg Age]

[Charts row]
  [Priority distribution — horizontal bar: Highest/High/Medium/Low/Lowest]
  [Work type distribution — doughnut: cap-development/discovery/maintenance/ops/unlabelled]

[Group-by controls: buttons for Provider | Work Type | OKR | Priority | None]

[Backlog table — grouped or flat depending on selection]
  Columns: Key | Summary | Priority | SP | Status | Labels | Age
  Sorted by: priority rank then age descending
  Group headers show: group name, item count, estimated/unestimated SP
```

## Group-by Feature

A row of toggle buttons above the table. Clicking one groups the table by that label dimension:

- **Provider** — groups by `provider-*` label; items with no provider label go under "No Provider"
- **Work Type** — groups by `cap-*` label
- **OKR** — groups by `OKR-OM-*` label; resolve OKR IDs to human-readable names using a lookup map
- **Priority** — groups by `priority` field (Highest → Lowest)
- **None** — flat table, no grouping (default)

Each group section is a collapsible `<details>` with a summary showing: group name, item count, SP sum. The table within each group follows the same column layout.

## Files to Create/Modify

### New files
- `apps/command-centre/templates/backlog.html` — page template
- `apps/command-centre/js/pages/backlog.js` — page module

### Modified files
- `apps/command-centre/js/router.js` — add `/backlog` route
- `apps/command-centre/index.html` — add nav link (clipboard icon) + script tag
- `apps/command-centre/css/layout.css` — add `.group-controls` button row and `.backlog-group` styles

No new CSS file needed — the group controls and table use existing component classes (`.chart-card`, `.table-card`, `table`, `.badge`, `.stat-card`).

## Implementation Details

### backlog.js structure

```
init()
  → load 'backlog' data
  → compute stats (total, estimated, unestimated, stale, avgAge, totalSP)
  → render stat cards into #backlogStats
  → render priority bar chart into #backlogPriorityChart
  → render work-type doughnut into #backlogWorkTypeChart
  → render table with default grouping (none) into #backlogTable
  → attach click handlers to group-by buttons

renderTable(items, groupBy)
  → if groupBy === 'none': flat sorted table
  → else: extract label dimension, group items, render collapsible sections

groupByLabel(items, dimension)
  → for each item, find labels matching prefix (e.g. 'provider-')
  → group into buckets; items with no matching label go to "Unlabelled"
  → sort groups by item count descending

OKR_NAMES lookup map — maps OKR-OM-* IDs to short readable names from the label taxonomy
```

### Priority ranking for sort
Highest=0, High=1, Medium=2, Low=3, Lowest=4. Unknown=5.

### Label coverage indicators
In the group-by view, show a coverage stat: "X of Y items labelled" for the active dimension. Highlight gaps.

## Verification

1. Navigate to `localhost:8080/#/backlog` — page loads with stats and table
2. Stat cards show correct totals matching the backlog JSON
3. Click each group-by button — table re-renders with collapsible grouped sections
4. Charts render: priority bar chart and work-type doughnut
5. Table rows link to Jira via issue key
6. Toggle dark/light theme — page re-renders correctly
