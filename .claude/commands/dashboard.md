# /dashboard — ProductCOS Dashboard Data Refresh

Manage data for the ProductCOS Command Centre dashboard. The portal reads flat JSON files from `apps/command-centre/data/`. This skill generates those files.

## Argument

$ARGUMENTS

## Operation Routing

| User says | Operation |
|-----------|-----------|
| "refresh home" | refresh-home |
| "refresh weekly" | refresh-weekly |
| "refresh okrs" | refresh-okrs |
| "refresh board" | refresh-board |
| "refresh all" | refresh-all |
| "serve", "open", "start" | serve |

---

## Operation: refresh-home

Generate `apps/command-centre/data/home/attention-flags.json` from current sprint data.

### Steps

1. Read `cache/ptl-team/sprint-issues.json` and `cache/ptl-team/index.json`
2. Identify attention flags:
   - **Blocked tickets** — any item with status containing "BLOCKED". Severity: `high` if storyPoints >= 5 or blocked > 14 days, else `medium`
   - **Stale in-progress** — items in "In Progress" with `updated` > 5 days ago. Severity: `medium`
   - **Unassigned items** — items with null assignee and storyPoints > 0. Severity: `low`
   - **Sprint health** — summary flag if blocked SP > 15% of total. Severity: `low`
3. Write `apps/command-centre/data/home/attention-flags.json`:

```json
{
  "generatedAt": "ISO timestamp",
  "flags": [
    {
      "severity": "high|medium|low",
      "category": "Blocked Ticket|Stale In-Progress|Unassigned|Sprint Health",
      "title": "Brief title with ticket key",
      "detail": "One-sentence explanation",
      "link": "UKI-XXXX or null"
    }
  ]
}
```

4. Report: "Generated {n} attention flags → apps/command-centre/data/home/attention-flags.json"

**Note:** `daily-kpis.json` requires BigQuery and is not yet available. The Home page shows sample KPI data with a "Sample Data" banner until BigQuery is connected.

---

## Operation: refresh-weekly

Generate `apps/command-centre/data/weekly/narrative.json` with a Claude-written weekly assessment.

### Steps

1. Read current sprint data from `cache/ptl-team/sprint-issues.json`
2. Read attention flags from `apps/command-centre/data/home/attention-flags.json` (run refresh-home first if missing)
3. Read OKR context from `context/current-okrs.md`
4. Generate narrative JSON:

```json
{
  "generatedAt": "ISO timestamp",
  "headline": "One-sentence headline (max 80 chars)",
  "summary": "2-3 sentence assessment paragraph",
  "highlights": ["Positive item 1", "Positive item 2", "Positive item 3"],
  "concerns": ["Concern 1", "Concern 2"]
}
```

5. Write to `apps/command-centre/data/weekly/narrative.json`
6. Report: "Generated weekly narrative → apps/command-centre/data/weekly/narrative.json"

**Note:** `performance.json` requires BigQuery and is not yet available. The Weekly page shows sample commercial data with a "Sample Data" banner.

---

## Operation: refresh-okrs

Parse `context/current-okrs.md` into structured JSON for the OKR dashboard page.

### Steps

1. Read `context/current-okrs.md`
2. Parse the markdown into structured JSON following this schema:

```json
{
  "period": "H1-2026",
  "team": "Coverage (Supply)",
  "lastUpdated": "date from file",
  "objectives": [
    {
      "name": "Objective name",
      "ref": "OM-XXXXX",
      "owner": "Owner name",
      "grade": 14.0,
      "status": "At Risk|Behind|On Track",
      "confidence": "High|Medium|Low|TBD",
      "keyResults": [
        {
          "name": "KR name",
          "ref": "OM-XXXXX",
          "target": "100%",
          "current": "0%",
          "grade": 0,
          "confidence": "On Track|Behind|At Risk|Not started",
          "milestones": [
            { "name": "Milestone name", "ref": "OM-XXXXX", "grade": 50.0, "confidence": "On Track" }
          ]
        }
      ]
    }
  ],
  "tribeKRs": [
    { "name": "KR name", "ref": "OM-XXXXX", "target": "18", "current": "0", "grade": 8.5, "confidence": "At Risk", "owner": "Name" }
  ]
}
```

3. Write to `apps/command-centre/data/okr/okr-data.json`
4. Read `apps/command-centre/data/okr/okr-history.json` (create if missing)
5. Append a new snapshot with today's date and grades per objective ref:

```json
{
  "snapshots": [
    { "date": "2026-02-18", "grades": { "OM-17613": 14.0, "OM-17013": 37.8 } }
  ]
}
```

Only append if the latest snapshot date differs from today.

6. Write updated history to `apps/command-centre/data/okr/okr-history.json`
7. Report: "OKR data refreshed. 4 objectives, {n} KRs parsed. History snapshot {'appended' | 'already exists for today'}."

---

## Operation: refresh-board

The Board page reads directly from `cache/ptl-team/` files. This operation simply triggers a Jira data pull.

### Steps

1. Run `/ptl-team pull` to refresh the ptl-team cache
2. Report: "Board data refreshed via /ptl-team pull"

---

## Operation: refresh-all

Run all refresh operations in sequence.

### Steps

1. Run refresh-board (pulls latest Jira data)
2. Run refresh-home (generates attention flags from fresh data)
3. Run refresh-okrs (parses OKRs, appends history)
4. Run refresh-weekly (generates narrative from all fresh data)
5. Report summary of all operations

---

## Operation: serve

Provide instructions to start the dashboard server.

### Steps

1. Report:
```
To start the ProductCOS dashboard:

  cd apps/command-centre && bash serve.sh

Then open http://localhost:8080 in your browser.

Pages:
  #/home   — Daily KPIs and attention flags
  #/weekly — Weekly commercial performance
  #/okrs   — OKR tracking and progress
  #/board  — Sprint board health
```

---

## Data File Locations

| File | Generated by | Read by |
|------|-------------|---------|
| `apps/command-centre/data/home/daily-kpis.json` | BigQuery (future) | Home page |
| `apps/command-centre/data/home/attention-flags.json` | refresh-home | Home page |
| `apps/command-centre/data/weekly/performance.json` | BigQuery (future) | Weekly page |
| `apps/command-centre/data/weekly/narrative.json` | refresh-weekly | Weekly page |
| `apps/command-centre/data/okr/okr-data.json` | refresh-okrs | OKR page |
| `apps/command-centre/data/okr/okr-history.json` | refresh-okrs | OKR page |
| `cache/ptl-team/sprint-issues.json` | /ptl-team pull | Board page (via symlink) |
| `cache/ptl-team/index.json` | /ptl-team pull | Board page (via symlink) |
| `cache/ptl-team/epics.json` | /ptl-team pull | Board page (via symlink) |
