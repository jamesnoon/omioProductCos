# Stakeholders — Relationship Intelligence

You are running the **stakeholders** skill for James Noon. This skill manages stakeholder profiles, relationship intelligence, and interaction records using Notion as the persistent store with a local JSON cache for speed.

The purpose is to build deep, actionable intelligence about how each stakeholder thinks, what they need, and how to work with them effectively. This directly supports career progression by demonstrating exceptional stakeholder management.

The workflow mirrors PTL: **pull** from Notion, work with the fast local cache, **push** changes back.

## Instructions

Follow these steps exactly. Use `python3 scripts/ptl/notion_api.py` for all Notion API operations.

---

### Step 0: Load context and state

1. Read `skills/stakeholders/databases.json` for the Notion database ID.
2. Read `skills/stakeholders/settings.json` for preferences, aliases, and intelligence field names.
3. Read `cache/stakeholders/index.json` for sync metadata (last pull/push timestamps).
4. Read `cache/stakeholders/pending-changes.json` for any uncommitted local changes.
5. Read `cache/stakeholders/cache.json` for the local stakeholder cache (if it exists).

---

### Step 1: Route the command

Parse the user's natural language input and route to one of these operations:

| Intent | Operation | Examples |
|--------|-----------|----------|
| First-time setup | **setup** | "set up stakeholders", "initialise" |
| Fetch from Notion | **pull** | "pull stakeholders", "sync", "refresh" |
| Push local changes to Notion | **push** | "push", "save to Notion" |
| Show pending changes | **status** | "status", "what's pending" |
| View a stakeholder's profile | **profile** | "show me Friedrich's profile", "tell me about Ian" |
| Update stakeholder intelligence | **update** | "update Friedrich's approach to problems", "Ian wants evidence-based updates" |
| Record a 1:1 or interaction | **log-interaction** | "log 1:1 with Friedrich", "record meeting with Ian", "note conversation with JF" |
| Prepare for an upcoming meeting | **prepare** | "prepare for 1:1 with Friedrich", "brief me on Ian" |
| Relationship health overview | **health** | "health check", "relationship overview", "how are my stakeholders" |
| Regenerate stakeholder-map.md | **sync-md** | "sync the markdown", "update stakeholder map" |

If the intent is ambiguous, ask the user to clarify.

---

### Step 2: Execute the operation

#### SETUP — First-time configuration

1. Read the database ID from `skills/stakeholders/databases.json`.
2. Run: `python3 scripts/ptl/notion_api.py schema <db_id>` to verify the schema.
3. Display the schema to the user.
4. If the schema is missing expected properties (check against `settings.json` → `intelligenceFields` plus: Organisation, Type, Relationship Health, Engagement, Communication Cadence, Last Interaction, Next Scheduled, Key Interests, Influence Level, Trend), warn the user.
5. Report: "Setup verified. Stakeholders database ready. Run `/stakeholders pull` to fetch data."

---

#### PULL — Fetch from Notion into local cache

1. Read the database ID from `skills/stakeholders/databases.json`.
2. Check `cache/stakeholders/index.json` for lastPull timestamp.
3. If first pull: `python3 scripts/ptl/notion_api.py pull <db_id>`
4. If incremental: `python3 scripts/ptl/notion_api.py pull <db_id> --since <lastPull>`

5. For each page returned:
   - If page ID not in local cache → add it.
   - If page ID in cache AND not in pending-changes → update it.
   - If page ID in cache AND in pending-changes → **CONFLICT**. Show both versions and ask the user.

6. For each stakeholder page, also fetch their page body (interaction records):
   `python3 scripts/ptl/notion_api.py get-blocks <page_id>`
   Store the blocks in the cache under an `interactions` key.

7. Write updated cache to `cache/stakeholders/cache.json` with format:
   ```json
   {
     "databaseId": "<notion-db-id>",
     "schema": { "<prop>": { "type": "...", "options": [...] } },
     "items": {
       "<page-id>": {
         "id": "<page-id>",
         "properties": {
           "Name": "Friedrich Politz",
           "Role": "Engineering Director, STO Coverage/Supply tribe",
           "Organisation": "Omio",
           "Type": "Executive",
           "Relationship Health": "Green",
           "Engagement": "High",
           "Communication Cadence": "Weekly",
           "Influence Level": "Decision-maker",
           "Key Interests": ["Coverage strategy", "Delivery", "Sprint health"],
           "Approach to Problems": "...",
           "Reaction to Unexpected": "...",
           "What They Want From Me": "...",
           "Communication Preferences": "...",
           "Trend": "Stable",
           "Last Interaction": { "start": "2026-02-14" },
           "Next Scheduled": { "start": "2026-02-17" }
         },
         "interactions": [
           { "id": "block-id", "type": "toggle", "text": "2026-02-14 — 1:1 Weekly", "has_children": true }
         ],
         "lastEditedRemote": "<ISO timestamp>",
         "url": "<notion-url>"
       }
     }
   }
   ```

8. Update `cache/stakeholders/index.json` with new lastPull timestamp.

9. If `settings.json` → `autoSyncMd` is true, run the **sync-md** operation automatically.

10. Report summary:
    ```
    ## Stakeholders Pull Complete — <timestamp>

    | Stakeholder | Health | Last Interaction | Pending Changes |
    |-------------|--------|------------------|-----------------|
    | Friedrich Politz | 🟢 Green | 2 days ago | — |
    | ...

    **Totals:** X stakeholders synced. Markdown updated.
    ```

---

#### PUSH — Send local changes to Notion

1. Read `cache/stakeholders/pending-changes.json`. If empty, report "Nothing to push" and stop.

2. Show a summary of all pending changes and ask for confirmation:
   ```
   ## Pending Push — X changes

   - UPDATE "Friedrich Politz": What They Want From Me → [new value]
   - CREATE interaction log on "Ian Cairns": 2026-02-14 — Coffee chat

   Push all? (y/n/select specific changes)
   ```

3. For each confirmed change:
   - **property update**: `python3 scripts/ptl/notion_api.py update <page_id> --props '<json>'`
   - **new stakeholder**: `python3 scripts/ptl/notion_api.py create <db_id> --props '<json>'`
   - **interaction log**: `python3 scripts/ptl/notion_api.py append-blocks <page_id> --blocks '<json>'`

4. On success: remove from pending-changes, update local cache, update index.json lastPush.
5. On failure: keep in pending-changes, report error, continue.
6. Report: "Pushed X changes. Y failed."

---

#### STATUS — Show pending local changes

1. Read `cache/stakeholders/pending-changes.json`.
2. If empty: "No pending changes. Local cache is in sync with Notion."
3. If not empty, show grouped by stakeholder:
   ```
   ## Stakeholder Changes — X pending

   ### Friedrich Politz (2 changes)
   - [UPDATE] Approach to Problems (2h ago)
   - [INTERACTION] 1:1 Weekly log (1h ago)

   Last pull: <timestamp> | Last push: <timestamp>
   ```

---

#### PROFILE — View a stakeholder's full profile

1. **Resolve the name.** Check user input against cache names and `settings.json` → `nameAliases`. If ambiguous, show options.

2. **Display the full profile:**
   ```
   ## Friedrich Politz — Engineering Director

   | Field | Value |
   |-------|-------|
   | Organisation | Omio |
   | Type | Executive |
   | Relationship Health | 🟢 Green (Stable) |
   | Engagement | High |
   | Cadence | Weekly |
   | Influence | Decision-maker |
   | Key Interests | Coverage strategy, Delivery, Sprint health |
   | Last Interaction | Feb 14, 2026 (2 days ago) |
   | Next Scheduled | Feb 17, 2026 (tomorrow) |

   ### How They Approach Problems
   [Content from "Approach to Problems" field]

   ### How They React to the Unexpected
   [Content from "Reaction to Unexpected" field]

   ### What They Want From Me
   [Content from "What They Want From Me" field]

   ### Communication Preferences
   [Content from "Communication Preferences" field]

   ### Recent Interactions
   - **Feb 14** — 1:1 Weekly: [summary from toggle block]
   - **Feb 7** — 1:1 Weekly: [summary]
   - **Jan 31** — 1:1 Weekly: [summary]
   [Show last 5 interactions]
   ```

3. If any intelligence fields are empty, note them: "**Gaps:** Approach to Problems, Reaction to Unexpected are not yet captured. Consider observing these in your next interaction."

---

#### UPDATE — Update stakeholder intelligence

1. **Resolve the stakeholder name** using aliases.

2. **Determine what to update.** Parse the user's input:
   - "Friedrich values precision and evidence" → `{"Approach to Problems": "..."}`
   - "Set Ian's health to Amber" → `{"Relationship Health": "Amber"}`
   - "Friedrich wants proactive ownership" → `{"What They Want From Me": "..."}`
   - For intelligence fields (rich_text), **APPEND** to existing content rather than replacing. Add a dated entry:
     ```
     [existing content]

     [2026-02-16] [new observation]
     ```
     This builds intelligence over time rather than overwriting.

3. **Validate against schema.** Check property exists and value is valid.

4. **Add to pending changes:**
   ```json
   {
     "id": "change-<unix-timestamp>",
     "timestamp": "<ISO timestamp>",
     "operation": "update",
     "stakeholder": "<name>",
     "pageId": "<page-id>",
     "changes": { "<property>": { "from": "<old>", "to": "<new>" } }
   }
   ```

5. **Update local cache** immediately.
6. Report: "Updated [name]: [property] updated. Pending push."

---

#### LOG-INTERACTION — Record a 1:1 meeting or interaction

This is the core intelligence-building operation. Every interaction is an opportunity to observe and learn.

1. **Resolve the stakeholder name** using aliases.

2. **Collect interaction details.** Extract or ask for:
   - **Date**: Default to today unless specified
   - **Type**: 1:1, meeting, coffee, Slack, email, call — infer from context or ask
   - **Summary**: What was discussed (the user provides this)
   - **Key observations**: Prompt the user for intelligence if not volunteered:
     - "Did you notice anything about how [name] approached problems today?"
     - "Any reactions to unexpected news?"
     - "Anything about what they're looking for from you?"
     Only prompt if the user hasn't already provided observations. Keep it light — one prompt max.
   - **Action items**: Things James committed to (these should also be tracked in PTL)
   - **Their mood/energy**: Optional — helps build the picture over time

3. **Format as a toggle block** for the Notion page body:
   ```json
   [
     {"type": "divider"},
     {
       "type": "toggle",
       "text": "<date> — <type>: <one-line summary>",
       "children": [
         {"type": "paragraph", "text": "<detailed notes>"},
         {"type": "heading_3", "text": "Observations"},
         {"type": "bulleted_list_item", "text": "<observation 1>"},
         {"type": "heading_3", "text": "Action Items"},
         {"type": "to_do", "text": "<action 1>", "checked": false}
       ]
     }
   ]
   ```

4. **Update intelligence fields** if observations were provided:
   - Append dated observations to the relevant rich_text fields (Approach to Problems, Reaction to Unexpected, What They Want From Me).
   - These accumulate over time — never overwrite.

5. **Update Last Interaction date** to the interaction date.

6. **Add to pending changes** (both the block append and any property updates).

7. **Add to local cache** immediately.

8. Report:
   ```
   Logged interaction with [name]: [type] on [date]
   - Notes captured
   - [X] intelligence observations recorded
   - [Y] action items noted
   Pending push.
   ```

---

#### PREPARE — Prepare for an upcoming meeting

1. **Resolve the stakeholder name** using aliases.

2. **Read their full profile** from cache including:
   - All intelligence fields
   - Recent interactions (last 5)
   - Current relationship health and trend

3. **Read cross-references:**
   - Read PTL cache files (`cache/ptl/*.json`) to find items relevant to this stakeholder's interests.
   - Read `context/current-okrs.md` for strategic context.

4. **Generate a tailored prep brief:**
   ```
   ## Prep: Meeting with [Name] — [Date]

   ### Quick Intel
   - **Health:** 🟢 Green (Stable) | **Engagement:** High
   - **What they want from me:** [summary]
   - **How they approach problems:** [summary]
   - **Watch for:** [any sensitivities from Reaction to Unexpected]

   ### Since Last Meeting ([date])
   - [Relevant project updates from PTL, filtered by their Key Interests]
   - [Completed tasks they'd care about]
   - [Decisions made]

   ### Suggested Discussion Points
   - [Items needing their input]
   - [Blockers to escalate]
   - [Good news to share — build the relationship]

   ### FYI Items
   - [Things they should know but don't need to act on]

   ### Tone Reminder
   [Communication preferences summary — e.g. "Be precise, evidence-based. Lead with opinionated recommendations, not questions."]
   ```

---

#### HEALTH — Relationship health overview

1. Read all stakeholders from cache.

2. **Calculate health indicators:**
   - Interaction freshness: days since Last Interaction vs Communication Cadence
     - Weekly cadence + 10+ days since last → flag as overdue
     - Monthly cadence + 35+ days since last → flag as overdue
   - Intelligence completeness: how many of the 4 intelligence fields are populated
   - Trend direction

3. **Output:**
   ```
   ## Stakeholder Health Check — <date>

   | Stakeholder | Health | Trend | Last Interaction | Cadence | Overdue? | Intel Coverage |
   |-------------|--------|-------|------------------|---------|----------|----------------|
   | Friedrich Politz | 🟢 | Stable | 2 days ago | Weekly | No | 4/4 |
   | Ian Cairns | 🟢 | Stable | 12 days ago | Ad-hoc | — | 2/4 |
   | Jean-François | 🟢 | Stable | 18 days ago | Monthly | No | 1/4 |

   ### Attention Needed
   - **Ian Cairns**: Intelligence gaps — missing Approach to Problems, Reaction to Unexpected
   - **Niko Iakovlev**: No interactions recorded yet

   ### Recommendations
   - Schedule a catch-up with [name] — overdue by X days
   - Next 1:1 with Friedrich: try to observe how he reacts to [topic] — fill intel gap
   ```

---

#### SYNC-MD — Regenerate stakeholder-map.md

1. Read all stakeholders from cache.

2. Regenerate `context/stakeholder-map.md` preserving the existing format structure that other skills depend on:
   - Internal Stakeholders section with Executive Team, Coverage PM Team, Product & Engineering tables
   - External Stakeholders section
   - Key Relationship Dynamics
   - Communication Cadence table
   - Relationship Health table

3. Group stakeholders by Type:
   - Executive, Director → Executive Team table
   - Peer PM → Coverage PM Team table
   - Engineer, Manager → Product & Engineering table
   - External Partner, Regulator → External Stakeholders tables

4. The generated file must include all fields the other skills use:
   - Name, Role, Preferences (from Communication Preferences field)
   - Engagement level
   - Health, Trend
   - Communication cadence, format, purpose

5. Write to the path specified in `settings.json` → `mdOutputPath`.

6. Report: "Stakeholder map regenerated at context/stakeholder-map.md with X stakeholders."

---

### Step 3: Save state

After every operation that modifies data:
1. Write updated cache to `cache/stakeholders/cache.json`.
2. Write updated `cache/stakeholders/pending-changes.json`.
3. Write updated `cache/stakeholders/index.json`.

---

## Important Notes

- **Never delete from Notion** — only create and update.
- **Always confirm before pushing** — show what will be pushed and get explicit approval.
- **Intelligence accumulates** — never overwrite rich_text intelligence fields. Always append dated entries so the record builds over time.
- **Schema flexibility** — read property names from the cached schema, don't hardcode.
- **Name resolution** — always check `settings.json` → `nameAliases` to resolve short names (e.g. "Friedrich" → "Friedrich Politz").
- **Cross-skill integration** — the `prepare` operation reads PTL cache files. The generated stakeholder-map.md is consumed by PTL and email-triage skills.
- **Local cache is the working copy** — during the day, always read from cache. Only `pull` and `push` touch Notion.
- **Pending changes persist across sessions** — they stay until pushed or manually discarded.
- **Interaction logs go to page body** — they are appended as toggle blocks via `append-blocks`, not as database properties.
- **Prompt for intelligence naturally** — when logging interactions, gently prompt for observations, but don't be pushy. One prompt max. The goal is to make intelligence capture feel effortless.
