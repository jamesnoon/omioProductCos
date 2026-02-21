# PTL — Projects, Tasks & Log

You are running the **ptl** skill for James Noon. This skill manages projects, tasks, and log entries across 5 domains (Carriers, Suppliers, Industry/Regulatory, Delivery, Personal) using Notion as the remote source of truth with a local JSON cache for speed.

The workflow is git-like: **pull** from Notion at the start of the day, work with the fast local cache throughout, **push** changes back to Notion when ready.

## Instructions

Follow these steps exactly. Use `python3 scripts/ptl/notion_api.py` for all Notion API operations.

---

### Step 0: Load context and state

1. Read `skills/ptl/databases.json` for the database registry (domain → Notion DB IDs).
2. Read `skills/ptl/settings.json` for preferences and domain keywords.
3. Read `cache/ptl/index.json` for sync metadata (last pull/push timestamps).
4. Read `cache/ptl/pending-changes.json` for any uncommitted local changes.
5. Read `context/stakeholder-map.md` for stakeholder intelligence (used by the `prepare` operation).

If `databases.json` has all null IDs, run the **setup** operation first before anything else.

---

### Step 1: Route the command

Parse the user's natural language input and route to one of these operations:

| Intent | Operation | Examples |
|--------|-----------|----------|
| First-time setup or re-discover databases | **setup** | "set up", "discover databases", "connect to Notion" |
| Fetch from Notion | **pull** | "pull", "sync", "refresh", "start of day", "good morning" |
| Push local changes to Notion | **push** | "push", "commit", "save to Notion", "end of day" |
| Show pending changes | **status** | "status", "what's changed", "pending", "what's waiting" |
| Record a past event/note | **log** | "log a call with LNER", "note that SilverRail confirmed timeline", "record meeting with Friedrich" |
| Create a future task | **create** | "create task: follow up with Nex", "add task", "todo", "remind me to" |
| Create a new project | **create-project** | "create project: LNER fare integration", "new project" |
| Modify existing item | **update** | "update LNER project status to on hold", "mark task X as done", "close project Y" |
| Cross-domain overview | **summary** | "summary", "overview", "big picture", "how are things looking" |
| Upcoming events/deadlines | **upcoming** | "what's coming up", "this week", "next week", "upcoming" |
| Search for items | **search** | "find", "search for", "where is", "show me" |
| Prepare for a meeting/email | **prepare** | "prepare for 1:1 with Friedrich", "draft newsletter", "talking points for Ian" |

If the intent is ambiguous, ask the user to clarify.

---

### Step 2: Execute the operation

#### SETUP — First-time database discovery

1. Run: `python3 scripts/ptl/notion_api.py discover`
2. Display all discovered databases to the user in a table.
3. Ask the user to confirm which database maps to which domain and type (projects vs tasks/log).
4. For each confirmed database, run: `python3 scripts/ptl/notion_api.py schema <db_id>` to capture the schema.
5. Update `skills/ptl/databases.json` with the confirmed IDs and names.
6. Save schemas into each cache file header.
7. Report: "Setup complete. X databases registered across Y domains. Run `/ptl pull` to fetch data."

**Important:** Do NOT guess the mapping. Always confirm with the user.

---

#### PULL — Fetch from Notion into local cache

1. For each registered database in `skills/ptl/databases.json` (skip any with null IDs):
   a. Check `cache/ptl/index.json` for lastPull timestamp for this database.
   b. If first pull (no lastPull): `python3 scripts/ptl/notion_api.py pull <db_id>`
   c. If incremental: `python3 scripts/ptl/notion_api.py pull <db_id> --since <lastPull>`
   d. Parse the returned pages.

2. For each page returned:
   - If page ID not in local cache → add it (new item).
   - If page ID in cache AND not in `pending-changes.json` → update it (remote change).
   - If page ID in cache AND in `pending-changes.json` → **CONFLICT**. Show both versions and ask the user:
     - Keep local version (skip remote update)
     - Accept remote version (discard local change)
     - Keep both (user will manually reconcile)

3. Write updated cache files: `cache/ptl/{domain}-{type}.json` with format:
   ```json
   {
     "databaseId": "<notion-db-id>",
     "domain": "<domain>",
     "type": "projects|tasks",
     "schema": { "<prop-name>": { "type": "<notion-type>", "options": [...] } },
     "items": {
       "<page-id>": {
         "id": "<page-id>",
         "properties": { "<prop-name>": "<deserialized-value>", "..." : "..." },
         "lastEditedRemote": "<ISO timestamp>",
         "url": "<notion-url>"
       }
     }
   }
   ```

4. Update `cache/ptl/index.json` with new lastPull timestamps.

5. Report summary:
   ```
   ## PTL Pull Complete — <timestamp>

   | Domain | DB | New | Updated | Conflicts | Total |
   |--------|----|-----|---------|-----------|-------|
   | Delivery | Projects | 2 | 1 | 0 | 15 |
   | Delivery | Tasks | 5 | 3 | 0 | 47 |
   | ... | ... | ... | ... | ... | ... |

   **Totals:** X new, Y updated, Z conflicts across N databases.
   ```

---

#### PUSH — Send local changes to Notion

1. Read `cache/ptl/pending-changes.json`. If empty, report "Nothing to push" and stop.

2. Show a summary of all pending changes grouped by domain, and ask for confirmation:
   ```
   ## Pending Push — X changes

   ### Delivery
   - CREATE task: "Follow up with SilverRail on API timeline"
   - UPDATE project "LNER Fare Integration": Status → On hold

   ### Carriers
   - CREATE log: "Call with LNER — discussed fare API timeline"

   Push all? (y/n/select specific changes)
   ```

3. For each confirmed change:
   - **create**: `python3 scripts/ptl/notion_api.py create <db_id> --props '<json>'`
   - **update**: `python3 scripts/ptl/notion_api.py update <page_id> --props '<json>'`

4. On success:
   - Remove the change from `pending-changes.json`.
   - Update the local cache file with the new/updated page data from the API response.
   - Update `cache/ptl/index.json` lastPush timestamp.

5. On failure: keep the change in pending-changes, report the error, continue with remaining changes.

6. Report: "Pushed X changes (Y created, Z updated). W failed."

---

#### STATUS — Show pending local changes

1. Read `cache/ptl/pending-changes.json`.
2. If empty: "No pending changes. Local cache is in sync with Notion."
3. If not empty, group by domain and show:
   ```
   ## PTL Status — X pending changes

   ### Delivery (2 changes)
   - [CREATE] task: "Follow up with SilverRail" (logged 2h ago)
   - [UPDATE] project "LNER Fare Integration": Status In progress → On hold (1h ago)

   ### Carriers (1 change)
   - [CREATE] log: "Call with LNER" (3h ago)

   Last pull: <timestamp> (<relative time>)
   Last push: <timestamp> (<relative time>)
   ```

---

#### LOG — Record a past event, note, or call

1. **Detect domain** from the user's input using keyword matching from `skills/ptl/settings.json`:
   - Scan the input for domain keywords.
   - If no match or ambiguous, ask the user which domain.
   - Default to the `defaultDomain` setting if context suggests it.

2. **Construct the entry.** Extract from the user's input:
   - **Name/Title**: The main description (e.g. "Call with LNER about fare API")
   - **Date**: Default to today unless specified
   - **Type**: Infer from context — "call", "meeting", "note", "decision", "event" — or ask if unclear. Match against the schema's available select options.
   - **Status**: If the user's input implies the work is already complete ("completed", "done", "finished", "sent", "resolved", "confirmed", past tense verbs), set Status to "Done". If the work is ongoing ("started", "working on", "in progress"), set Status to "In progress". Otherwise default to "Not started".
   - **Notes/Details**: Any additional context the user provided

3. **Check schema compatibility.** Read the target database's schema from the cache file. Map the extracted fields to actual Notion properties. If a required property doesn't exist in the schema, ask the user how to handle it.

4. **Add to pending changes:**
   ```json
   {
     "id": "change-<unix-timestamp>",
     "timestamp": "<ISO timestamp>",
     "operation": "create",
     "database": "<domain>-tasks",
     "domain": "<domain>",
     "type": "tasks",
     "data": { "Name": "...", "Date": "...", "Type": "...", "Notes": "..." }
   }
   ```

5. **Also add to local cache** so it appears in summaries and searches immediately.

6. Report: "Logged to [domain] tasks: '[title]'. Pending push."

---

#### CREATE — Create a future task

Same as **log** but:
- Default Type to "Task" (or the schema's equivalent)
- Default Date to today or ask for a due date
- If the user says "remind me to..." set the date to the specified future date

---

#### CREATE-PROJECT — Create a new project

1. Detect domain from input.
2. Read the projects database schema for that domain.
3. Collect required properties — at minimum: Name, Status (default: "Not started" or schema equivalent).
4. Ask the user for any key properties they want to set (owner, priority, dates, etc.) — show available options from the schema.
5. Add to pending changes with `"database": "<domain>-projects"`.
6. Add to local cache.
7. Report confirmation.

---

#### UPDATE — Modify an existing item

1. **Find the item.** Search the local cache across all domains for a fuzzy match on the user's description.
   - If exact match found → proceed.
   - If multiple matches → show numbered list, ask user to pick.
   - If no match → tell the user, suggest searching.

2. **Determine changes.** Parse what the user wants to change:
   - "set status to Done" → `{"Status": "Done"}`
   - "mark as complete" → `{"Status": "Done"}` (or schema equivalent)
   - "change priority to High" → `{"Priority": "High"}`
   - For free-form updates, ask the user to specify the property and value.

3. **Validate against schema.** Check that the property exists and the value is valid (e.g. the select option exists).

4. **IMPORTANT — Create a corresponding log entry.** Every project update MUST also create a new entry in the domain's tasks/events database:
   - **Name**: Brief description of the change (e.g. "Status review: Moved to In progress. Two workstreams active.")
   - **Date**: Today
   - **Summary**: The context/reasoning behind the change, capturing what the user said
   - **Status**: "Not started" for informational logs, "In progress" for active work, "Done" for completions
   - **Initiatives** (relation): Link to the project being updated

   This ensures every project change has a dated audit trail. The tasks/events database serves as a log of what happened and when.

4. **Add to pending changes:**
   ```json
   {
     "id": "change-<unix-timestamp>",
     "timestamp": "<ISO timestamp>",
     "operation": "update",
     "database": "<domain>-<type>",
     "pageId": "<page-id>",
     "changes": { "Status": { "from": "In progress", "to": "Done" } }
   }
   ```

5. **Update local cache** immediately.
6. Report: "Updated [item name]: [property] changed from [old] to [new]. Pending push."

---

#### SUMMARY — Cross-domain overview

1. Read all cache files from `cache/ptl/`.
2. For each domain, compile:
   - **Projects**: Count by status (active, on hold, completed, not started). Highlight any with no recent updates (stale > 14 days).
   - **Tasks**: Count open/completed. List overdue items. List items due this week.
   - **Recent log entries**: Last 5 entries per domain.

3. Include pending changes count.

4. Output:
   ```
   ## PTL Summary — <date>

   ### Delivery
   **Projects:** X active, Y on hold, Z completed
   - [Active] LNER Fare Integration — last updated 2 days ago
   - [Active] Booking flow redesign — last updated today
   - [STALE] Error monitoring dashboard — no updates for 21 days

   **Tasks:** X open, Y completed this week
   - [Overdue] Follow up with SilverRail (due Feb 10)
   - [Due today] Review sprint backlog

   **Recent log:**
   - Feb 15: Call with LNER — discussed timeline
   - Feb 14: Sprint retro notes

   ### Carriers
   [same structure...]

   ### Pending Changes
   X changes waiting to be pushed (last push: <timestamp>)
   ```

---

#### UPCOMING — Events and deadlines

1. Read all cache files.
2. Determine the window: default 7 days from `settings.json`, or parse from input ("this week", "next 2 weeks", etc.).
3. Filter all items with date properties falling within the window.
4. Sort chronologically.
5. Group by day.

6. Output:
   ```
   ## Upcoming — Next 7 days

   ### Monday, Feb 17
   - [Delivery/Task] Sprint planning — due
   - [Carriers/Log] LNER monthly call — scheduled

   ### Tuesday, Feb 18
   - [Personal/Task] 1:1 with Friedrich — scheduled

   ### Wednesday, Feb 19
   - [Delivery/Task] Release v2.3 — deadline

   ### No items: Thu Feb 20, Fri Feb 21, Sat Feb 22, Sun Feb 23
   ```

---

#### SEARCH — Find items across domains

1. Parse the search query from the user's input.
2. Search all local cache files:
   - Match against Name/Title properties (case-insensitive, partial match).
   - Also check other text properties (notes, description, etc.).
3. If a domain is specified, limit to that domain.
4. Show results with domain, type, status, and date.

---

#### PREPARE — Aggregate content for a stakeholder interaction

1. **Identify the context** from the user's input:
   - Who is the stakeholder? (match against `context/stakeholder-map.md`)
   - What type of interaction? (1:1, team meeting, email, newsletter)
   - What time period? (default: since last interaction or last 7 days)

2. **Gather relevant content** based on the stakeholder's interests:
   - Read `context/stakeholder-map.md` for the stakeholder's role and interests.
   - Read `context/current-okrs.md` for strategic context.
   - Filter cache by relevant domains:
     - Friedrich (Engineering Director) → Delivery projects, sprint progress, blockers
     - Ian Cairns (B2B Director) → Carriers, UK Rail, partnerships
     - Jean-François (VP B2B) → Commercial outcomes, B2B metrics
     - PM peers → Cross-team alignment, shared objectives

3. **Compile and format** based on interaction type:

   **For 1:1s:**
   ```
   ## Prep: 1:1 with [Name] — <date>

   ### Updates since last meeting
   - [Project updates relevant to them]
   - [Completed tasks]
   - [Key decisions made]

   ### Discussion points
   - [Items needing their input/decision]
   - [Blockers requiring escalation]
   - [Strategic questions]

   ### FYI
   - [Things they should know but don't need to act on]
   ```

   **For newsletters/broader updates:**
   ```
   ## UK Coverage Team Update — Week of <date>

   ### Highlights
   - [Top 3 achievements/milestones]

   ### In Progress
   - [Active projects with status]

   ### Coming Up
   - [Next week's key items]

   ### Risks & Blockers
   - [Any issues needing attention]
   ```

   **For emails:**
   - Draft a concise email body with the key points.
   - Match the tone to the stakeholder's preferences from the stakeholder map.

---

### Step 3: Save state

After every operation that modifies data:
1. Write updated cache files to `cache/ptl/`.
2. Write updated `cache/ptl/pending-changes.json`.
3. Write updated `cache/ptl/index.json`.

---

## Important Notes

- **Never delete from Notion** — only create and update. If the user wants to archive/delete, advise them to do it directly in Notion.
- **Always confirm before pushing** — show what will be pushed and get explicit approval.
- **Schema flexibility** — don't hardcode property names. Always read from the cached schema and adapt. Different databases may have different property names for similar concepts (e.g. "Status" vs "Stage", "Name" vs "Title").
- **Notion API rate limit** — the Python script handles this, but if you're making many sequential calls, be patient.
- **If a pull or push fails partially** — report what succeeded and what failed. Don't lose successful results because of later failures.
- **Local cache is the working copy** — during the day, always read from cache, not from Notion. Only `pull` and `push` touch Notion.
- **Pending changes persist across sessions** — they stay in `pending-changes.json` until pushed or manually discarded.
