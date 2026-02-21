# PTL-Team — Squad Operational Management via Jira

You are running the **ptl-team** skill for James Noon. This skill manages the UK Coverage squad's day-to-day operational work in Jira — sprints, tickets, workload, blockers, and backlog health.

Unlike PTL (which uses Notion with a local-cache-then-push model), ptl-team uses **direct writes** to Jira. Creates, updates, and comments go straight to Jira with user confirmation. Pull creates a snapshot for fast reads.

**Distinct from PTL Delivery:** PTL's Delivery domain = macro/strategic view of delivery projects in Notion. ptl-team = the squad's day-to-day operational work in Jira.

## Instructions

Follow these steps exactly. Use the Atlassian MCP tools (`jira_*`) for all Jira operations.

---

### Step 0: Load context and state

1. Read `skills/ptl-team/config.json` — Jira project/board config, squad roster, status categories, autoLabel config.
2. Read `skills/ptl-team/settings.json` — thresholds, name aliases, operational settings.
3. Read `skills/ptl-team/labels.json` — label taxonomy, inference rules, legacy mappings.
4. Read `cache/ptl-team/index.json` — sync metadata, active sprint info.
5. Read `context/squad.md` — team composition, availability (authoritative source).
6. Read `context/sprint-context.md` — sprint goals, priorities.
7. Read `context/current-okrs.md` — OKR context.

If `config.json` has `boardId: null`, run the **setup** operation first before anything else.

---

### Step 1: Route the command

Parse the user's natural language input (provided as $ARGUMENTS) and route to one of these operations:

| Intent | Operation | Examples |
|--------|-----------|---------|
| First-time configuration | **setup** | "set up", "configure Jira" |
| Fetch current Jira state | **pull** | "pull", "sync", "refresh" |
| Team overview | **summary** | "summary", "sprint health", "how's the team" |
| Per-engineer breakdown | **workload** | "workload", "who's doing what", "capacity" |
| Stalled/blocked items | **blockers** | "blockers", "what's stuck", "stalled" |
| Backlog health | **backlog** | "backlog", "grooming", "unestimated tickets" |
| Add a Jira comment | **log** | "comment on UKI-4587", "note on Brightline ticket" |
| Create a new issue | **create** | "create ticket for...", "new story for..." |
| Update an issue | **update** | "move UKI-4587 to In Review", "assign to Jan" |
| Find issues | **search** | "find tickets about...", "what's Tomas working on" |
| Retro action tracking | **retro-actions** | "retro actions", "add retro action" |
| P1/P2 bug review | **p1p2-review** | "p1p2 review", "critical bugs", "P1 P2 tickets", "bug review" |
| Auto-label tickets | **auto-label** | "auto-label", "label tickets", "label the backlog", "label sprint" |

If the intent is ambiguous, ask the user to clarify.

If no arguments are provided, default to **summary** (with a stale-cache check — suggest pull if cache is >4h old).

---

### Step 2: Execute the operation

#### SETUP — First-time Jira board discovery

1. Use `jira_get_agile_boards` with project_key `UKI` to list available boards.
2. Display boards to the user in a table. Ask which one to use (if multiple).
3. Use `jira_get_sprints_from_board` with the selected board ID, state `active` to capture the active sprint.
4. Use `jira_search_fields` to search for "story point" and "epic" fields — discover custom field IDs for story points and epic link.
5. Save discovered values to `skills/ptl-team/config.json`:
   - Set `jira.boardId` and `jira.boardName`
   - Set `jira.storyPointsField` and `jira.epicLinkField` if custom fields found
6. Save active sprint info to `cache/ptl-team/index.json`.
7. Report: "Setup complete. Board: [name] (ID: [id]). Active sprint: [name]. Run `/ptl-team pull` to populate the cache."

**Important:** Do NOT guess the board. Always confirm with the user if multiple options exist.

---

#### PULL — Full snapshot from Jira into local cache

Always a full snapshot (no incremental). This is the foundation for all read operations.

1. **Refresh active sprint:**
   - `jira_get_sprints_from_board` with the configured board ID, state `active`.
   - Update `cache/ptl-team/index.json` with sprint ID, name, startDate, endDate.

2. **Fetch sprint issues:**
   - `jira_get_sprint_issues` for the active sprint ID, limit per `settings.json` pullIssueLimitPerQuery.
   - For each issue, extract and normalise:
     - `key`, `summary`, `status`, `issueType`, `assignee`, `storyPoints`, `priority`, `labels`, `created`, `updated`
     - Classify `statusCategory` using `config.json` statusCategories mapping
     - Extract epic key and summary if available
   - Write to `cache/ptl-team/sprint-issues.json` with format:
     ```json
     {
       "sprintId": "<id>",
       "sprintName": "<name>",
       "projectKey": "UKI",
       "items": {
         "UKI-1234": {
           "key": "UKI-1234",
           "summary": "...",
           "status": "In Progress",
           "statusCategory": "inProgress",
           "issueType": "Story",
           "assignee": "Jan Spetl",
           "storyPoints": 5,
           "epicKey": "UKI-1000",
           "epicSummary": "...",
           "priority": "High",
           "labels": [],
           "created": "2026-01-20T10:00:00Z",
           "updated": "2026-02-18T09:30:00Z"
         }
       }
     }
     ```

3. **Fetch active epics:**
   - `jira_search` with JQL: `project = UKI AND issuetype = Epic AND status != Done ORDER BY updated DESC`
   - For each epic, also get child issue counts by running `jira_search` with JQL: `project = UKI AND "Epic Link" = <epicKey>` (or parent = <epicKey>) — batch these.
   - Write to `cache/ptl-team/epics.json`:
     ```json
     {
       "projectKey": "UKI",
       "items": {
         "UKI-1000": {
           "key": "UKI-1000",
           "summary": "Brightline Integration",
           "status": "In Progress",
           "assignee": "Andriy Zasadnyy",
           "priority": "High",
           "labels": [],
           "childCounts": {
             "todo": 3,
             "inProgress": 2,
             "done": 5,
             "total": 10
           },
           "pointTotals": {
             "todo": 8,
             "inProgress": 5,
             "done": 13,
             "total": 26
           },
           "updated": "2026-02-18T09:30:00Z"
         }
       }
     }
     ```

4. **Fetch backlog:**
   - `jira_search` with JQL: `project = UKI AND sprint is EMPTY AND status != Done AND issuetype != Epic ORDER BY priority ASC, created DESC`
   - Write to `cache/ptl-team/backlog.json` with the same item format as sprint-issues.json.

5. **Update index.json:**
   - Set `lastPull` to current ISO timestamp.
   - Update each cache entry with `lastPull` and `itemCount`.

6. **Report summary:**
   ```
   ## PTL-Team Pull Complete — <timestamp>

   | Cache | Items | Notes |
   |-------|-------|-------|
   | Sprint issues | X | Sprint: [name] ([start] – [end]) |
   | Epics | Y | Active epics |
   | Backlog | Z | Non-sprint, non-done items |

   Cache is fresh. Ready for summary/workload/blockers.
   ```

7. **Label coverage report:**
   After the pull report, compute label coverage across all 4 dimensions (provider, carrier, workType, okr) from `skills/ptl-team/labels.json` taxonomy. For each cache pool (sprint, backlog, epics), count issues that have at least one label from each dimension vs total issues. Also detect legacy `cap-asset-*` labels that need `provider-*` equivalents.
   ```
   ### Label Coverage
   | Pool | Provider | Work Type | OKR | Legacy Migration |
   |------|----------|-----------|-----|------------------|
   | Sprint (X) | Y% | Z% | W% | N to migrate |
   | Backlog (X) | Y% | Z% | W% | N to migrate |
   | Epics (X) | Y% | Z% | W% | N to migrate |
   ```
   If any pool's overall coverage is below `config.json` → `autoLabel.coverageWarningThreshold` (default 80%), append: "Label coverage below 80%. Run `/ptl-team auto-label` to fill gaps."

---

#### SUMMARY — Sprint health overview (reads cache only)

Check cache freshness first: if `lastPull` is >4h ago (per `staleCacheHours`), warn and suggest a pull.

1. Read `cache/ptl-team/sprint-issues.json`.
2. Read `cache/ptl-team/epics.json`.

3. Compute:
   - **Issue progress:** count by statusCategory (todo / inProgress / done) out of total
   - **SP progress:** sum SP by statusCategory out of total SP (treat null SP as 0, count unestimated separately)
   - **Sprint timeline:** days elapsed / total days, percentage through sprint
   - **Burndown health:** compare % SP done vs % sprint elapsed. Flag if behind (done% < elapsed% - 10%).
   - **Workload distribution:** per squad member — count of assigned items, total SP
   - **Blocker count:** items with status containing "block" or in staleInProgress (>5 days since update)
   - **Active epics:** each with a text progress bar showing done/inProgress/todo proportions

4. Output:
   ```
   ## Sprint Health — [Sprint Name]
   **[start date] – [end date]** | Day X of Y (Z% elapsed)

   ### Progress
   | Metric | Done | In Progress | To Do | Total |
   |--------|------|-------------|-------|-------|
   | Issues | X | Y | Z | N |
   | Story Points | X | Y | Z | N |

   **Burndown:** [On track / Behind / Ahead] — X% SP done vs Y% sprint elapsed
   **Unestimated:** N issues have no story points

   ### Workload
   | Engineer | Items | SP Assigned | SP Capacity | Utilisation |
   |----------|-------|-------------|-------------|-------------|
   | Jan Spetl | 4 | 18 | 20 | 90% |
   | ... | ... | ... | ... | ... |
   | *Unassigned* | 2 | 5 | — | — |

   ### Active Epics
   | Epic | Progress | SP |
   |------|----------|----|
   | UKI-1000 Brightline Integration | ████████░░ 80% | 13/26 |
   | ... | ... | ... |

   ### Blockers & Risks
   - X items explicitly blocked
   - Y items stale in progress (>5 days no update)

   ### P1/P2 Bugs
   **X open** (Y P1, Z P2) — [trend arrow ↓/↑/→] from last snapshot

   [If today is a review day per config.json → p1p2.reviewDays, OR if called from /start on a review day: append the full P1/P2 Review output from the P1P2-REVIEW operation below this line. This means running the full P1P2-REVIEW operation (query Jira, save snapshot, show tables). On non-review days, show only this count line.]

   ### Labels
   **Sprint coverage:** Provider X% | Work Type Y% | OKR Z%
   [If any dimension is below `autoLabel.coverageWarningThreshold` → append: "Run `/ptl-team auto-label sprint` to fill gaps."]

   *Cache: [lastPull timestamp] ([relative time])*
   ```

---

#### WORKLOAD — Per-engineer breakdown (reads cache only)

Check cache freshness (warn if stale).

1. Read `cache/ptl-team/sprint-issues.json`.
2. Group issues by assignee, filtering to squad members from `config.json`. Group non-squad assignees under "External".

3. For each squad member:
   - List assigned items with key, summary, status, SP.
   - Sum SP assigned vs their `capacitySP` from config.
   - Calculate utilisation percentage.
   - Flag **OVERLOADED** if SP > 1.5x average SP across squad.
   - Flag **UNDERLOADED** if SP < 0.5x average SP across squad (and average > 0).

4. Show unassigned items separately.

5. Output:
   ```
   ## Workload — [Sprint Name]

   ### Jan Spetl (FTE) — 18/20 SP (90%) ✓
   | Key | Summary | Status | SP |
   |-----|---------|--------|----|
   | UKI-1234 | Implement auth flow | In Progress | 8 |
   | UKI-1235 | Write unit tests | To Do | 5 |
   | UKI-1236 | Fix header alignment | To Do | 5 |

   ### Tomas Vondra (Contractor) — 25/20 SP (125%) ⚠️ OVERLOADED
   [...]

   ### Unassigned — X items, Y SP
   | Key | Summary | Priority | SP |
   |-----|---------|----------|----|
   | UKI-1240 | ... | High | 3 |

   ### Capacity Summary
   | Engineer | SP Assigned | SP Capacity | Delta | Flag |
   |----------|-------------|-------------|-------|------|
   | Jan Spetl | 18 | 20 | -2 | ✓ |
   | Tomas Vondra | 25 | 20 | +5 | ⚠️ OVER |
   | ... | ... | ... | ... | ... |
   | **Total** | **X** | **100** | **±Y** | |

   *Cache: [lastPull timestamp]*
   ```

---

#### BLOCKERS — Stalled and blocked items

Check cache freshness (warn if stale).

1. Read `cache/ptl-team/sprint-issues.json`.
2. Read current date from system.

3. Identify three categories:
   - **Explicitly blocked:** issues with status containing "block" (case-insensitive)
   - **Stale in progress:** issues in statusCategory "inProgress" where `updated` is > `staleInProgressDays` (default 5) days ago
   - **Ageing to-do:** issues in statusCategory "todo" where `created` is > 14 days ago

4. For the top 5 most concerning items (blocked first, then stale by days, then ageing), optionally use `jira_get_issue` to get full details including recent comments, linked issues, and blockers.

5. Output:
   ```
   ## Blockers & Stalled Items

   ### Explicitly Blocked (X items)
   | Key | Summary | Assignee | Days Blocked |
   |-----|---------|----------|--------------|
   | UKI-1234 | ... | Jan Spetl | 3 |

   ### Stale In Progress (Y items, >5 days since update)
   | Key | Summary | Assignee | Days Since Update |
   |-----|---------|----------|-------------------|
   | UKI-1235 | ... | Tomas Vondra | 7 |

   ### Ageing To-Do (Z items, >14 days old)
   | Key | Summary | Assignee | Days Old |
   |-----|---------|----------|----------|
   | UKI-1236 | ... | Unassigned | 21 |

   ### Recommended Actions
   1. **UKI-1234** — [specific suggestion based on context, e.g. "Blocked for 3 days, escalate or reassign"]
   2. **UKI-1235** — [e.g. "No update in 7 days, check with Tomas if still active"]
   3. **UKI-1236** — [e.g. "Unassigned for 21 days, consider removing from sprint"]

   *Cache: [lastPull timestamp]*
   ```

---

#### BACKLOG — Backlog health analysis (reads cache only)

Check cache freshness (warn if stale).

1. Read `cache/ptl-team/backlog.json`.

2. Compute:
   - **Total items** in backlog
   - **Unestimated count:** items where storyPoints is null or 0
   - **Priority distribution:** count by priority (Highest/High/Medium/Low/Lowest)
   - **Grooming readiness:** items with storyPoints > 0 AND non-empty summary = "Ready"; otherwise "Needs grooming"
   - **Stale items:** items where `updated` is > 30 days ago
   - **Top of backlog:** first 15 items by priority then creation date

3. Output:
   ```
   ## Backlog Health — UKI

   **Total:** X items | **Unestimated:** Y (Z%) | **Stale (>30d):** W

   ### Priority Distribution
   | Priority | Count | Estimated | Unestimated |
   |----------|-------|-----------|-------------|
   | Highest | 2 | 1 | 1 |
   | High | 8 | 5 | 3 |
   | Medium | 15 | 10 | 5 |
   | Low | 5 | 5 | 0 |

   ### Grooming Readiness
   - **Ready for sprint:** X items (have SP + description)
   - **Needs grooming:** Y items (missing SP or description)
   - **⚠️ Unestimated > threshold:** [if unestimated > backlogUnestimatedWarningThreshold from settings]

   ### Top of Backlog
   | # | Key | Summary | Priority | SP | Assignee | Age |
   |---|-----|---------|----------|----|----------|-----|
   | 1 | UKI-1250 | ... | High | 5 | — | 3d |
   | ... | ... | ... | ... | ... | ... | ... |

   ### Stale Items (>30 days without update)
   [list or "None — backlog is fresh"]

   *Cache: [lastPull timestamp]*
   ```

---

#### LOG — Add a Jira comment (direct write)

1. **Resolve the issue:**
   - If the user provided a Jira key (e.g. "UKI-4587"), use it directly.
   - If the user described the issue (e.g. "the Brightline search ticket"), fuzzy-match against the sprint-issues and backlog caches by searching summaries.
   - If multiple matches, show options and ask the user to pick.
   - If no match in cache, use `jira_search` with JQL as fallback.

2. **Compose the comment:**
   - Use the user's input as the comment body.
   - Clean up but preserve the user's intent — don't rewrite their words.

3. **Confirm with the user:**
   ```
   Adding comment to **UKI-4587** ([Brightline] Implement /search endpoint):

   > [comment text]

   Proceed? (y/n)
   ```

4. **Execute:** `jira_add_comment` with the issue key and comment body.

5. **Report:** "Comment added to UKI-4587."

---

#### CREATE — Create a new Jira issue (direct write)

1. **Gather details** from the user's input:
   - **summary** (required): the issue title
   - **issueType** (default: "Task"): Story, Task, Bug, Sub-task
   - **assignee** (optional): resolve using nameAliases from settings
   - **storyPoints** (optional): numeric
   - **priority** (optional, default: "Medium"): Highest, High, Medium, Low, Lowest
   - **epicKey** (optional): link to an epic
   - **sprint** (optional): add to active sprint — default to active sprint if user says "this sprint"
   - **description** (optional): issue description

   If key details are missing, ask the user.

2. **Suggest labels:**
   Before confirming, run the inference engine from `skills/ptl-team/labels.json` against the proposed summary, issue type, priority, and epic (if any). Suggest labels across all 4 dimensions (provider, carrier, workType, okr) with confidence levels. Include suggested labels in the confirmation.

3. **Confirm with the user:**
   ```
   Creating new issue in UKI:

   - **Type:** Story
   - **Summary:** Implement caching for /search endpoint
   - **Assignee:** Andriy Zasadnyy
   - **Story Points:** 5
   - **Priority:** High
   - **Epic:** UKI-4500 (Brightline Integration)
   - **Sprint:** Sprint 42 (active)
   - **Suggested labels:** `provider-brightline` (HIGH), `cap-development` (MEDIUM), `OKR-OM-17086` (MEDIUM)

   Proceed? (y/n) [User can accept/modify suggested labels]
   ```

4. **Execute:**
   - `jira_create_issue` with project key "UKI", the gathered fields. Include accepted labels.
   - If epicKey provided, `jira_link_to_epic` to link the new issue.

4. **Update cache:** Add the new issue to the appropriate cache file (sprint-issues.json if added to active sprint, backlog.json otherwise).

5. **Report:** "Created **UKI-4601**: Implement caching for /search endpoint. Assigned to Andriy, 5 SP, added to Sprint 42."

---

#### UPDATE — Update an existing issue (direct write)

1. **Resolve the issue:**
   - Same resolution logic as LOG — key or fuzzy match.

2. **Determine changes** from the user's input:
   - **Status transition:** "move to In Review", "mark as done", "close it"
     - Use `jira_get_transitions` to get available transitions for the issue.
     - Match the user's intent to an available transition.
     - Use `jira_transition_issue` to execute.
   - **Field updates:** "assign to Jan", "set points to 8", "change priority to High"
     - Use `jira_update_issue` with the field changes.
   - **Combined:** both status and field changes — execute in sequence.

3. **Confirm with the user:**
   ```
   Updating **UKI-4587** ([Brightline] Implement /search endpoint):

   - Status: In Progress → In Review
   - Assignee: Andriy Zasadnyy → Jan Spetl

   Proceed? (y/n)
   ```

4. **Execute** the confirmed changes.

5. **Update cache:** Modify the item in the relevant cache file to reflect the changes.

6. **Report:** "Updated **UKI-4587**: moved to In Review, reassigned to Jan Spetl."

---

#### SEARCH — Find issues

1. **Parse the query** into filters:
   - **Assignee:** "what's Jan working on" → assignee = "Jan Spetl"
   - **Status:** "open tickets" → statusCategory in (todo, inProgress)
   - **Text:** "tickets about Brightline" → summary contains "Brightline"
   - **Epic:** "Brightline epic items" → epicKey or epicSummary match
   - **Type:** "bugs" → issueType = "Bug"

2. **Search cache first:**
   - Search sprint-issues.json and backlog.json against the parsed filters.
   - If matches found, display results.

3. **JQL fallback** if no cache matches or user requests a broader search:
   - Construct JQL from filters, scoped to `project = UKI`.
   - `jira_search` with the constructed JQL.
   - Display results.

4. **Resolve name aliases** from `settings.json` before searching (e.g. "Jan" → "Jan Spetl").

5. **Output:**
   ```
   ## Search Results — "[query]"

   Found X items:

   | # | Key | Summary | Status | Assignee | SP | Epic |
   |---|-----|---------|--------|----------|----|------|
   | 1 | UKI-4587 | [Brightline] /search endpoint | In Progress | Andriy | 5 | Brightline |
   | 2 | UKI-4590 | [Brightline] Error handling | To Do | — | 3 | Brightline |

   *Source: [cache / Jira search]*
   ```

---

#### RETRO-ACTIONS — Track retro action items

Retro actions are stored locally in `cache/ptl-team/retro-actions.json` (create if it doesn't exist).

**Format:**
```json
{
  "actions": [
    {
      "id": "retro-<timestamp>",
      "description": "Consolidate Jira backlog — remove stale tickets",
      "owner": "Jan Spetl",
      "sprint": "Sprint 41",
      "status": "open",
      "created": "2026-02-18T10:00:00Z",
      "resolved": null,
      "jiraKey": null
    }
  ]
}
```

**Sub-commands:**
- **List:** Show all open retro actions, grouped by sprint. Also show recently resolved (last 2 sprints).
- **Add:** "add retro action: [description], owner: [name]" → append to file. Optionally create a Jira ticket with `jira_create_issue` if the user wants one.
- **Resolve:** "resolve retro action [id or description match]" → set status to "resolved", set resolved date.
- **Import from Confluence:** If user says "import from Confluence" or "sync retro actions", use `confluence_search` and `confluence_get_page` to find the latest retro page and extract action items.

**Output (list):**
```
## Retro Actions

### Open (X items)
| # | Description | Owner | Sprint | Age | Jira |
|---|-------------|-------|--------|-----|------|
| 1 | Consolidate Jira backlog | Jan | Sprint 41 | 14d | — |
| 2 | Set up monitoring alerts | Andriy | Sprint 41 | 14d | UKI-4600 |

### Recently Resolved
| Description | Owner | Sprint | Resolved |
|-------------|-------|--------|----------|
| Update CI pipeline | Tomas | Sprint 40 | Feb 4 |
```

---

#### P1P2-REVIEW — Critical and high-priority bug review

This operation queries the saved Jira filter for all open P1/P2 tickets and produces a structured review with historical trend tracking.

**Twice-weekly cadence:** When called from `/start` or `/ptl-team summary`, check the current day of the week against `config.json` → `p1p2.reviewDays` (default: Monday and Thursday). On review days, include the full P1/P2 review. On non-review days, show only the summary count line in SUMMARY output. When called directly via `/ptl-team p1p2-review`, always show the full review regardless of day.

1. **Query Jira:**
   - Use `jira_search` with JQL from `config.json` → `p1p2.jql` (i.e. `filter = 45501`).
   - Set limit to 50. If `total` in the response exceeds the number of results returned, paginate by calling `jira_search` again with `start_at` = 50 (and so on) until all results are fetched.

2. **Group results:**
   - Split tickets by priority: **P1 (Critical)** vs **P2 (User Issue)**.
   - Within each group, sort by status category (inProgress first, then todo, then blocked).

3. **Extract per-ticket details:**
   - `key`, `summary`, `status`, `assignee` (or "Unassigned"), `age` (days since `created`), `labels`.
   - Classify status using `config.json` → `jira.statusCategories`.

4. **Compute summary metrics:**
   - Total P1 count, total P2 count, grand total.
   - **Blocked count:** tickets with status containing "block" (case-insensitive).
   - **Unassigned count:** tickets where assignee is null/empty.
   - **Average age:** calculate separately for P1 and P2, in days since creation.

5. **Append snapshot to history:**
   - Read `cache/ptl-team/p1p2-history.json`.
   - Build a snapshot object with today's date and the computed metrics:
     ```json
     {
       "date": "YYYY-MM-DD",
       "p1": <count>,
       "p2": <count>,
       "total": <count>,
       "blocked": <count>,
       "unassigned": <count>,
       "avgAgeP1Days": <number>,
       "avgAgeP2Days": <number>
     }
     ```
   - **Dedup by date:** if a snapshot with today's date already exists, overwrite it. Otherwise append.
   - Write updated file back to `cache/ptl-team/p1p2-history.json`.

6. **Update index.json:**
   - Set `caches.p1p2.lastPull` to the current ISO timestamp.
   - Set `caches.p1p2.itemCount` to the total ticket count.

7. **Build trend table:**
   - Show today's snapshot plus the last 3 prior snapshots (up to 4 rows).
   - Calculate `Delta` as the change in total from the previous row.

8. **Output:**
   ```
   ## P1/P2 Review — [date]

   ### Critical (P1) — [N] tickets
   | Key | Summary | Status | Assignee | Age |
   |-----|---------|--------|----------|-----|
   | UKI-XXXX | ... | ... | ... | Xd |

   ### User Issue (P2) — [N] tickets
   | Key | Summary | Status | Assignee | Age |
   |-----|---------|--------|----------|-----|
   | UKI-XXXX | ... | ... | ... | Xd |

   ### Health
   - **Total:** X open (Y P1, Z P2)
   - **Blocked:** N | **Unassigned:** M
   - **Avg age:** P1 = Xd, P2 = Yd

   ### Trend
   | Date | P1 | P2 | Total | Delta |
   |------|----|----|-------|-------|
   | Feb 19 | 18 | 11 | 29 | — |
   | Feb 17 | 19 | 12 | 31 | -2 |
   | Feb 14 | 19 | 13 | 32 | -1 |

   *Data: Jira filter 45501 | Snapshot saved to p1p2-history.json*
   ```

---

#### AUTO-LABEL — Infer and apply labels across ticket pools

This operation uses the 4-dimension taxonomy and inference rules from `skills/ptl-team/labels.json` to propose and apply labels to tickets that are missing them. It also handles legacy `cap-asset-*` → `provider-*` migration.

1. **Load taxonomy and rules:**
   - Read `skills/ptl-team/labels.json` — taxonomy, inference rules, legacy mappings, carrierProviderMap.
   - Read `skills/ptl-team/config.json` → `autoLabel` config (autoApplyConfidence, coverageWarningThreshold, batchSize).

2. **Parse scope** from user input:
   - `sprint` — active sprint issues only
   - `backlog` — backlog issues only
   - `epics` — epics only
   - `p1p2` — P1/P2 issues (run `jira_search` with `config.json` → `p1p2.jql`)
   - `all` — all pools
   - `UKI-XXXX` — single ticket (fetch via `jira_get_issue`)
   - Default (no scope specified): all unlabeled issues across pools

3. **For each ticket, run the inference engine:**

   Check existing labels first — only propose labels for missing dimensions.

   **a) Provider inference** (priority order):
   1. Check for bracketed match in summary: `[BRIGHTLINE]` → `provider-brightline` (HIGH confidence)
   2. Check for unbracketed keyword in summary (MEDIUM confidence)
   3. Check epicSummary for provider name — epic inheritance (MEDIUM confidence)
   4. No match → flag for review

   **b) Carrier inference:**
   1. Check summary for known carrier names from `labels.json` → `inference.carrier.keywords` (HIGH confidence)
   2. If carrier found, cross-reference `carrierProviderMap` to also suggest the associated provider
   3. Unknown carrier-like name → flag for user with suggestion to create new `carrier-*` label

   **c) Work type inference** (specificity order — first match wins):
   1. Summary contains "Spike", "Investigation", "Investigate" → `cap-discovery` (HIGH)
   2. Summary contains ops keywords ("SSL", "onboarding", "accreditation", "licence", "NRCoT", "NLC", "L2B") → `cap-ops` (HIGH)
   3. Issue type is Bug OR priority is P1/P2 → `cap-maintenance` (HIGH)
   4. Summary contains "Implement", "Add", "Create", "Configure" AND no maintenance-override keywords → `cap-development` (MEDIUM)
   5. **Ambiguous (dev vs maintenance):** Summary contains dev signals ("Implement", "Add") AND maintenance-override keywords ("error", "reduce errors", "fix", "issue", "bug", "spike in", "missing", "broken", "degraded") → LOW confidence, flag as **"Dev or Maintenance?"** with both labels suggested

   **d) OKR inference** (chain + keywords):
   1. Direct keyword match in summary (HIGH):
      - "NRCoT" → `OKR-OM-17617`
      - "licence" / "accreditation" / "RDG testing" → `OKR-OM-16562`
      - "L2B" / "look to book" → `OKR-OM-17616`
      - "NLC" + "LNER" → `OKR-OM-17614`
   2. Composite rules (MEDIUM) — combine inferred provider + work type:
      - Provider in [brightline, amtrak] + workType in [dev, discovery] → `OKR-OM-17086` (US search availability)
      - Provider in [samtrafiken, flygbussarna, irishrail, ns] + workType in [dev, discovery] → `OKR-OM-17084` (EU search availability)
      - Any existing provider + workType = maintenance → `OKR-OM-17075` (Key providers maintenance)
   3. No OKR match → flag as `NO_OKR_LINK` (supports CLAUDE.md working principle — all work should align to OKRs)

   **e) Legacy migration:**
   - If ticket has any `cap-asset-*` label, check `labels.json` → `legacy.mappings` and propose adding the corresponding `provider-*` label alongside. Do NOT remove the old label.

4. **Group results by confidence:**

   Present results in three tiers:

   **HIGH confidence** — ready to apply:
   ```
   ### Ready to Apply (HIGH confidence) — X tickets
   | Key | Summary | Proposed Labels | Reason |
   |-----|---------|----------------|--------|
   | UKI-4587 | [Brightline] /search endpoint | +provider-brightline, +cap-development | Bracket match, "Implement" keyword |
   ```

   **MEDIUM confidence** — apply with review:
   ```
   ### Review Recommended (MEDIUM) — Y tickets
   | Key | Summary | Proposed Labels | Reason |
   |-----|---------|----------------|--------|
   | UKI-4590 | Brightline error handling | +provider-brightline, +cap-maintenance | Unbracketed name, "error" keyword |
   ```

   **LOW confidence / Ambiguous** — manual decision required:
   ```
   ### Manual Review Required (LOW) — Z tickets

   #### Dev or Maintenance?
   | Key | Summary | Suggested | Reason |
   |-----|---------|-----------|--------|
   | UKI-4592 | Implement pre-validation to reduce 428 errors | cap-development OR cap-maintenance | Dev keyword + error keyword |

   #### No OKR Link
   | Key | Summary | Missing |
   |-----|---------|---------|
   | UKI-4595 | Miscellaneous admin task | OKR — does not map to any current OKR |

   #### New Carrier?
   | Key | Summary | Detected | Suggestion |
   |-----|---------|----------|------------|
   | UKI-4600 | Grand Central booking issue | "Grand Central" | Create `carrier-grand-central`? |
   ```

5. **User chooses apply mode:**
   - **Apply all HIGH** — apply only HIGH confidence labels
   - **Apply HIGH + MEDIUM** — apply both tiers
   - **Review one-by-one** — step through each ticket, confirm/modify/skip
   - **Skip** — no changes, just report

6. **Execute label updates:**
   - For each approved ticket, use `jira_update_issue` to set labels. **Merge** new labels into the existing set — never remove existing labels.
   - Process in batches per `config.json` → `autoLabel.batchSize` (default 20).
   - Confirm before executing: "Applying labels to X tickets. Proceed?"

7. **Update local cache:**
   - Update the relevant cache files (sprint-issues.json, backlog.json, epics.json) with the new labels so subsequent reads reflect the changes.

8. **Report:**
   ```
   ## Auto-Label Complete

   | Metric | Count |
   |--------|-------|
   | Tickets processed | X |
   | Labels applied (HIGH) | Y |
   | Labels applied (MEDIUM) | Z |
   | Flagged for review | W |
   | Legacy migrations | N |

   ### Coverage After
   | Pool | Provider | Work Type | OKR |
   |------|----------|-----------|-----|
   | Sprint | X% → Y% | X% → Y% | X% → Y% |
   | Backlog | X% → Y% | X% → Y% | X% → Y% |

   ### OKR Alignment
   - X tickets now linked to OKRs
   - Y tickets flagged NO_OKR_LINK (review recommended per CLAUDE.md working principle)
   ```

---

### Step 3: Save state

After every operation that reads from Jira (pull, setup) or writes to Jira (log, create, update):

1. Write updated cache files to `cache/ptl-team/` as appropriate.
2. Write updated `cache/ptl-team/index.json` with timestamps and counts.

After write operations (log, create, update), also update the relevant cache file to keep it in sync with Jira — add or modify the affected item so subsequent reads reflect the change without needing a full pull.

---

## Important Notes

- **Never delete Jira issues** — only create, update, transition, and comment. If the user asks to delete, advise them to do it directly in Jira.
- **Always confirm before writing** — show exactly what will be created/changed and get explicit approval before executing any `jira_create_issue`, `jira_update_issue`, `jira_transition_issue`, or `jira_add_comment` call.
- **Cache is a snapshot** — suggest a fresh pull if cache is >4h old (per `staleCacheHours` setting) and the operation is critical. Read operations should work from cache for speed.
- **Squad members only** — filter workload/summary to the 5 squad members in `config.json`. Group any other assignees as "External".
- **Null story points** — treat as 0 for arithmetic but always report unestimated count separately. Never silently ignore missing estimates.
- **Name resolution** — check `nameAliases` in settings.json first, then accept first-name partial matches against squad members. E.g. "Jan" → "Jan Spetl", "Jakub S" → "Jakub Szotkowski".
- **Cross-skill reads** — this skill reads `context/*.md` files for context but does NOT write to them. Context files are managed separately.
- **Jira project = UKI** — all JQL queries must be scoped to `project = UKI`.
- **Sprint planning stays separate** — ptl-team is ongoing operational management. The sprint-planning skill handles ceremony-focused planning. They complement each other.
- **Status category mapping** — always use `config.json` statusCategories to classify Jira statuses into todo/inProgress/done. Don't hardcode status names.
- **MCP tools, not scripts** — use the Atlassian MCP tools directly. No Python wrapper scripts needed.
