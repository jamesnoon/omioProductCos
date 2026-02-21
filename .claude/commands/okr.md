# OKR — Objectives & Key Results

You are running the **okr** skill for James Noon. This skill manages OKR data from the Oboard API (source of truth), maintains a local markdown reference (`context/current-okrs.md`), tracks progress over time, and cross-references OKRs against delivery projects.

The workflow: **rebuild** fetches live data from the API and regenerates the local file. Between rebuilds, **status** reads the fast local copy. **history** tracks grade changes over time for stakeholder reporting.

## Instructions

Follow these steps exactly. Use `python3 connectors/oboard/client.py` for all Oboard API operations.

---

### Step 0: Load context and state

1. Read `skills/okr/settings.json` for configuration (objective IDs, workspace/interval, confidence mappings, type mappings).
2. Read `cache/okr/index.json` for sync metadata (last rebuild timestamp, element counts).
3. Read `context/current-okrs.md` for the current local OKR snapshot.
4. Read `cache/okr/progress-history.md` for the progress tracking log.

---

### Step 1: Route the command

Parse the user's natural language input and route to one of these operations:

| Intent | Operation | Examples |
|--------|-----------|----------|
| Refresh OKR data from API | **rebuild** | "rebuild OKRs", "refresh OKRs", "sync OKRs", "update OKR data" |
| Link Jira issues to an OKR | **add-jira** | "add UKI-4819 to OM-17616", "link Jira to KR", "connect issue to OKR" |
| Quick view from local file | **status** | "OKR status", "how are OKRs looking", "show OKRs", "where are we" |
| Cross-reference against delivery | **coverage** | "OKR coverage", "which projects have OKR links", "missing OKR links" |
| Full outer join integrity check | **integrity** | "OKR integrity", "outer join", "data integrity", "mapping table" |
| View or snapshot history | **history** | "OKR history", "show progress over time", "grade changes" |
| Submit a check-in | **check-in** | "check in on OKRs", "submit OKR update" |

If the intent is ambiguous, ask the user to clarify.

---

### Step 2: Execute the operation

#### REBUILD — Fetch all OKR data from API and regenerate local markdown

This is the core operation. It fetches live data from Oboard and overwrites `context/current-okrs.md`.

**Inputs:**
- Default: fetch all objectives listed in `settings.json` → `topLevelObjectiveIds`
- Optional `--ids` argument: override with specific IDs for a partial rebuild

**Process:**

1. **Fetch objectives.** For each ID in `topLevelObjectiveIds` (or the `--ids` override):
   a. Run: `python3 connectors/oboard/client.py get-element --element-id <id>`
   b. Parse the JSON response to extract: `id`, `displayId`, `name`, `grade`, `confidenceLevelId`, `automaticConfidenceLevelId`, `users[0].displayName`, `typeId`, `childCount`

2. **Fetch children.** For each objective:
   a. Run: `python3 connectors/oboard/client.py get-nested --parent-id <id>`
   b. Parse children. For each child:
      - If `childCount > 0` AND `typeId != 5` (not a Jira issue): recurse by running `get-nested` again with this child as parent (max depth 3)
      - Map fields using `settings.json` mappings

3. **Fetch tribe KRs.** For each ID in `tribeKrIds`:
   a. Run: `python3 connectors/oboard/client.py get-element --element-id <id>`

4. **Map API fields to markdown columns:**
   - `grade` → Grade (format as percentage, e.g. "14.0%")
   - `confidenceLevelId` → Confidence (map via `settings.json` → `confidenceLevels`). If null, check `automaticConfidenceLevelId`
   - `users[0].displayName` → Owner
   - `displayId` → Ref (e.g. "OM-17613")
   - `id` → API ID
   - Type: map `typeId` via `settings.json` → `typeMapping`. For milestones, use `levelName` or default to "Milestone"
   - `currentValue` → Current (show "—" if null)
   - `targetValue` → Target (format as percentage or number)

5. **Set check-in flags.** Set all `check-in` values to `true` (the `defaultCheckIn` from settings). After rebuild, inform the user they should review and set any non-check-in items to `false` manually.

6. **Write `context/current-okrs.md`** in the exact existing format:

   ```markdown
   # Current OKRs

   **Period:** H1-2026
   **Team:** Coverage (Supply)
   **Tribe Parent API ID:** 2835874
   **Last Updated:** <today's date>

   ---

   ## Objective N: <name> (<displayId>)

   **Owner:** <owner>
   **API ID:** <id>
   **Type:** Objective
   **Check-in:** true
   **Confidence:** <notes — preserve existing if available, otherwise use mapped value>
   **Status:** <mapped confidence level>
   **Grade:** <grade>%

   | Key Result | Ref | API ID | Type | Check-in | Target | Current | Grade | Confidence | Owner |
   |------------|-----|--------|------|----------|--------|---------|-------|------------|-------|
   | <name> | <displayId> | <id> | Key Result | true | <target> | <current> | <grade> | <confidence> | <owner> |

   #### Milestones under <KR name> (<KR displayId>)

   | Milestone | Ref | API ID | Type | Check-in | Grade | Confidence | Owner |
   |-----------|-----|--------|------|----------|-------|------------|-------|
   | <name> | <displayId> | <id> | Milestone | true | <grade> | <confidence> | <owner> |

   ---
   ```

   End with the Tribe-Level KRs section and the OKR Summary table (same format as the existing file).

7. **Append to progress history.** For each objective and KR (not milestones), append a row to `cache/okr/progress-history.md`:
   - If the objective/KR section doesn't exist yet, create it with headers
   - Calculate Delta: difference from the previous row's grade (or "—" for first entry)
   - Format: `| <date> | <grade>% | <delta> | <confidence> |`

8. **Update sync metadata.** Write to `cache/okr/index.json`:
   ```json
   {
     "lastRebuild": "<ISO timestamp>",
     "lastHistoryUpdate": "<ISO timestamp>",
     "objectiveCount": <count>,
     "totalElements": <total>
   }
   ```

9. **Report summary:**
   ```
   ## OKR Rebuild Complete — <timestamp>

   | Objective | Grade | Change | Confidence |
   |-----------|-------|--------|------------|
   | <name> | <grade>% | <delta from previous> | <confidence> |

   **Totals:** X objectives, Y KRs, Z milestones fetched.
   Updated: context/current-okrs.md
   History appended: cache/okr/progress-history.md

   ⚠️ All check-in flags set to true. Review and set false where not applicable.
   ```

---

#### ADD-JIRA — Link Jira issue(s) to an OKR element

1. **Parse the user's input.** Extract:
   - Jira key(s): e.g. "UKI-4819" or "UKI-4819, UKI-4820"
   - Target OKR element: by OM-XXXXX ref, name fragment, or API ID

2. **Resolve the target element.** Search `context/current-okrs.md` for the target:
   - If OM-XXXXX ref given → find matching row, extract API ID
   - If name fragment → fuzzy match against element names, confirm with user if ambiguous
   - If API ID given → use directly

3. **Confirm with the user:**
   ```
   Will link Jira UKI-4819 to:
     OM-17616 — Mitigate risks from new UK L2B thresholds (API ID: 3018322)
   Proceed? (y/n)
   ```

4. **Execute:** Run `python3 connectors/oboard/client.py add-jira --parent-id <api-id> --jira-issue-ids <keys>`

5. **Report result** from the command output.

---

#### STATUS — Quick view from local markdown

1. Read `context/current-okrs.md` (do NOT call the API — this is the fast local view).
2. Read `cache/okr/index.json` for last rebuild timestamp.
3. Read `cache/okr/progress-history.md` for recent deltas.

4. **Present a summary:**
   ```
   ## OKR Status — <date>
   Last rebuild: <timestamp> (<relative time>)

   | Objective | Grade | Trend | Confidence | Owner |
   |-----------|-------|-------|------------|-------|
   | UK Regulatory Compliance | 14.0% | ↑ +2.0% | At Risk | James (sole) |
   | Integrate new providers | 37.8% | — | Behind | Coverage team |
   | ... | ... | ... | ... | ... |

   ### Flagged Items (check-in = true, confidence ≠ On Track)
   - OM-17614: New NLC setup for LNER — 0%, Not started
   - OM-17615: RDG request to clean up NLCs — 0%, Not started
   ```

   The "Trend" column comes from comparing the latest two entries in progress-history.md. Show "—" if only one snapshot exists.

5. If the last rebuild was more than 7 days ago, suggest: "Consider running `/okr rebuild` to refresh data."

---

#### COVERAGE — Cross-reference OKRs against delivery projects

1. Read `cache/ptl/delivery-projects.json` — extract all items and their `OKR Link` field.
2. Read `context/current-okrs.md` — extract all OKR refs (OM-XXXXX).

3. **Classify delivery projects:**
   - **Linked:** `OKR Link` contains a valid OM-XXXXX that exists in current-okrs.md
   - **Unmapped:** `OKR Link` is "Unmapped" or contains an OM-XXXXX not found in current-okrs.md
   - **Missing:** `OKR Link` is empty

4. **Classify OKR elements:**
   - **Covered:** At least one delivery project links to this OKR ref
   - **Uncovered:** No delivery projects link to this OKR ref

5. **Report:**
   ```
   ## OKR Coverage Report — <date>

   ### Delivery Projects Missing OKR Links (<count>)
   | Project | Current Status | Execution Status |
   |---------|---------------|------------------|
   | SJ Night trains beds | In progress | On track |
   | NEX extra luggage | In progress | On track |

   ### Delivery Projects with Unmapped Links (<count>)
   | Project | OKR Link (current) | Suggestion |
   |---------|-------------------|------------|
   | Translink | Unmapped | Review and assign |

   ### OKRs with No Delivery Projects (<count>)
   | OKR | Ref | Grade | Confidence |
   |-----|-----|-------|------------|
   | Sign 30 new TSP contracts | OM-17110 | 0% | At Risk |

   ### Coverage Summary
   | Metric | Count |
   |--------|-------|
   | Delivery projects total | X |
   | Linked to OKRs | Y |
   | Missing OKR link | Z |
   | OKR elements total | A |
   | Covered by delivery | B |
   | Uncovered | C |
   ```

---

#### INTEGRITY — Full outer join of OKR elements and delivery projects

This operation produces a single table joining ALL OKR elements (from `context/current-okrs.md`) with ALL delivery projects (from `cache/ptl/delivery-projects.json`) to visualise the complete mapping and catch data integrity issues. Run this periodically to verify OKR Link correctness.

**No API calls.** This reads only from local files.

**Process:**

1. Read `context/current-okrs.md`. Extract every OKR element (objectives, KRs, milestones) into a flat list with: Ref (OM-XXXXX), Name, Type, Grade, Confidence, Owner, Parent Objective name.

2. Read `cache/ptl/delivery-projects.json`. Extract every delivery project with: Name, Current Status, Execution Status, OKR Link field value. Parse the OM-XXXXX ref from the OKR Link field (ignore the parenthetical description).

3. **Perform a full outer join** on OKR Ref = Delivery Project OKR Link ref:
   - **Matched rows:** An OKR element and one or more delivery projects share the same OM-XXXXX ref.
   - **OKR-only rows:** An OKR element with no delivery project linking to it (right side is null).
   - **Delivery-only rows:** A delivery project whose OKR Link ref doesn't match any OKR element, or whose OKR Link is empty/missing.

4. **Group and present by parent objective.** Within each objective group, show matched rows first, then OKR-only rows. After all objective groups, show delivery-only rows.

5. **Output format:**

   ```
   ## OKR ↔ Delivery Integrity Check — <date>

   ### Objective 1: <name> (<ref>)

   | OKR Element | OKR Ref | Type | Grade | Delivery Project | Status | Exec Status | Match |
   |-------------|---------|------|-------|------------------|--------|-------------|-------|
   | UK Rail Retail Licence renewal | OM-16562 | KR | 40.0% | Accreditation - COA | In progress | On track | ✓ |
   | New NLC setup for LNER | OM-17614 | Milestone | 0.0% | LNER NLC | In progress | — | ✓ |
   | RDG NLC cleanup | OM-17615 | Milestone | 0.0% | Omio / RDG NLC modifications | In progress | Blocked | ✓ |
   | Some uncovered milestone | OM-17999 | Milestone | 0.0% | — | — | — | ⚠️ No delivery |
   | ... | ... | ... | ... | ... | ... | ... | ... |

   ### Objective 2: <name> (<ref>)
   [same structure...]

   ### Delivery Projects with No OKR Match

   | Delivery Project | OKR Link (raw) | Status | Issue |
   |------------------|----------------|--------|-------|
   | Translink | (empty) | Backlog | No OKR link set |
   | SJ night trains | (empty) | Backlog | No OKR link set |
   | Some project | OM-99999 (Something) | In progress | Ref not found in OKRs |

   ### Integrity Summary

   | Metric | Count |
   |--------|-------|
   | OKR elements total | A |
   | Covered by ≥1 delivery project | B |
   | Uncovered (no delivery project) | C |
   | Delivery projects total | X |
   | Linked to valid OKR | Y |
   | Empty OKR Link | Z |
   | Invalid/unresolved OKR Link | W |

   ### Issues Found
   - ⚠️ [N] OKR elements have no delivery project coverage
   - ⚠️ [N] delivery projects have no OKR link
   - ⚠️ [N] delivery projects link to an OKR ref not found in current-okrs.md
   ```

6. **One-to-many handling:** If multiple delivery projects link to the same OKR ref, show one row per delivery project (the OKR columns repeat). If multiple OKR elements share a ref (shouldn't happen), flag it as a data error.

7. **Special cases:**
   - Delivery projects with compound OKR Links (e.g. "OM-17614 + OM-17615") should be split and matched to each ref separately. Flag these with a note.
   - OKR elements of type "Jira issue" (typeId=5) should be excluded from the join — they are leaf nodes, not linkable targets.
   - Filter to only James's OKR elements (owned by James Noon or under his objectives) unless the user requests a broader view.

---

#### HISTORY — View or snapshot progress history

1. Read `cache/okr/progress-history.md`.

2. **If the user wants to view history:** Display the full history or filter by objective/KR name.

3. **If the user wants to snapshot (manual):** Read current grades from `context/current-okrs.md` and append rows to `cache/okr/progress-history.md` for each objective and KR (same logic as the rebuild's history step, but without calling the API).

4. **Report:**
   ```
   ## OKR Progress History

   ### UK Regulatory Compliance (OM-17613)
   | Date | Grade | Delta | Confidence |
   |------|-------|-------|------------|
   | 2026-02-18 | 14.0% | — | At Risk |
   | 2026-02-25 | 16.5% | +2.5% | At Risk |

   #### UK Rail Retail Licence renewal (OM-16562)
   | Date | Grade | Delta | Confidence |
   |------|-------|-------|------------|
   | 2026-02-18 | 40.0% | — | Behind |
   | 2026-02-25 | 42.0% | +2.0% | Behind |
   ```

---

#### CHECK-IN — Template-driven OKR check-in workflow

A three-phase workflow for submitting OKR check-ins to Oboard: **generate** a pre-filled draft, optionally **review** changes, then **submit** updates via the API.

**Sub-command routing:**
- `/okr check-in` (no arguments) → runs **GENERATE**
- `/okr check-in review` → runs **REVIEW**
- `/okr check-in submit` → runs **SUBMIT**

---

##### Phase 1: GENERATE — Create a pre-filled check-in draft

1. **Read current OKR data.** Parse `context/current-okrs.md` and extract all elements (objectives, KRs, milestones) where `check-in = true`. For each element, extract: name, ref (OM-XXXXX), API ID, type, grade, confidence, owner, target, current value, and parent objective name.

2. **Read the template.** Read `skills/okr/check-in-template.md`. Extract the template body (everything after the closing `-->` comment). If the file has no template body, use this default:

   ```
   **CW:** {{weekNumber}}

   **Status:** {{status-signal}}

   **Progress update**
   {{comment-general}}

   **Risks**
   {{comment-risks}}
   ```

3. **Populate placeholders.** For each check-in element, create a section with a metadata header followed by the populated template:

   **Auto-populated placeholders** (filled from OKR data):
   - `{{name}}` → element name
   - `{{ref}}` → display ID (e.g. "OM-16562")
   - `{{api_id}}` → Oboard element ID
   - `{{type}}` → mapped type (Objective / Key Result / Milestone)
   - `{{grade}}` → current grade as percentage (e.g. "40.0%")
   - `{{confidence}}` → current confidence level name (e.g. "Behind")
   - `{{owner}}` → element owner name
   - `{{target}}` → target value (KRs only; "—" for milestones/objectives)
   - `{{current}}` → current value (KRs only; "—" for milestones/objectives)
   - `{{parent_objective}}` → name of the parent objective
   - `{{weekNumber}}` → current ISO week number (e.g. "8" for CW8)

   **Auto-derived placeholders** (skill computes from data):
   - `{{status-signal}}` → traffic light emoji based on current confidence:
     - On Track / Closed → 🟢
     - Behind / At Risk → 🟡
     - Not started / Abandoned / Backlog → 🔴

   **User-editable placeholders** (left empty for the user to fill in):
   - `{{comment-general}}` → progress update text
   - `{{comment-risks}}` → risks, blockers, delays
   - `{{new_current_value}}` → new progress value (optional, integer)
   - `{{new_confidence}}` → new confidence level name (optional)

4. **Write the draft.** Write the populated output to `cache/okr/check-in-draft.md`. Each element gets a section with read-only metadata (for parsing during submit) and the editable template body:

   ```markdown
   # OKR Check-in Draft

   **Generated:** <today's date and time>
   **Elements:** <count> (check-in = true)
   **Week:** CW<weekNumber>
   **Source:** context/current-okrs.md

   > For each element below:
   > 1. Fill in the **Progress update** and **Risks** sections
   > 2. Optionally set **New Current Value** and **New Confidence**
   > 3. Leave an element's fields empty to skip it on submit
   >
   > Then run `/okr check-in submit` to push updates to Oboard.

   ---

   ### <name> (<ref>)

   <!-- metadata — do not edit -->
   - **API ID:** <api_id>
   - **Type:** <type>
   - **Parent:** <parent_objective>
   - **Owner:** <owner>
   - **Current Grade:** <grade>
   - **Current Confidence:** <confidence>
   - **Target:** <target>
   - **Current Value:** <current>

   <!-- check-in body — edit below -->
   **CW:** <weekNumber>

   **Status:** <status-signal>

   **Progress update**
   <empty — fill in>

   **Risks**
   <empty — fill in>

   <!-- optional updates -->
   **New Current Value:**
   **New Confidence:**

   ---
   ```

5. **Report to user:**
   ```
   ## Check-in Draft Generated

   Draft written to `cache/okr/check-in-draft.md` with N elements (CW<weekNumber>).

   | Element | Ref | Type | Current Grade | Confidence | Status Signal |
   |---------|-----|------|---------------|------------|---------------|
   | ... | ... | ... | ... | ... | 🟢/🟡/🔴 |

   **Next steps:**
   1. Edit `cache/okr/check-in-draft.md` — fill in Progress update and Risks for each element
   2. Run `/okr check-in review` to preview changes (optional)
   3. Run `/okr check-in submit` to push updates to Oboard
   ```

---

##### Phase 2: REVIEW — Preview changes before submitting (optional)

1. **Read the draft.** Read `cache/okr/check-in-draft.md`. If the file doesn't exist, tell the user to run `/okr check-in` first.

2. **Parse each element section.** For each element in the draft (delimited by `### <name> (<ref>)` headings), extract:
   - API ID (from the `**API ID:**` metadata line)
   - Ref (from the section heading)
   - Name (from the section heading)
   - Current values (grade, confidence — from the metadata block)
   - Check-in body: the text between `<!-- check-in body -->` and `<!-- optional updates -->`, specifically:
     - `**Progress update**` content (the `comment-general` text)
     - `**Risks**` content (the `comment-risks` text)
   - Optional updates:
     - `**New Current Value:**` value (if filled in)
     - `**New Confidence:**` value (if filled in)

3. **Classify elements:**
   - **Has check-in:** Progress update or Risks text has been filled in (non-empty)
   - **Has value/status change:** New Current Value or New Confidence is set
   - **Unchanged:** All editable fields are empty — will be skipped on submit

4. **Report a diff summary:**
   ```
   ## Check-in Review

   **Elements with check-in comment:** X
   **Elements with value/status changes:** Y
   **Unchanged (will skip):** Z

   ### Elements with Check-ins

   | Element | Ref | Comment | Value Change | Confidence Change |
   |---------|-----|---------|-------------|-------------------|
   | UK Rail Retail Licence renewal | OM-16562 | "Assertis testing started..." | — | — |
   | New NLC setup for LNER | OM-17614 | "Awaiting LNER response" | — | Not started → Behind |

   ### Elements Unchanged (will skip)
   - OM-17615: RDG request to clean up NLCs
   - OM-17617: NRCoT Changes

   Run `/okr check-in submit` to push the X check-ins to Oboard.
   ```

---

##### Phase 3: SUBMIT — Push check-in updates to Oboard

Uses **POST `/api/v1/checkin`** — see `connectors/oboard/check-in-api.md` for full spec.

1. **Read the draft.** Read `cache/okr/check-in-draft.md`. If the file doesn't exist, tell the user to run `/okr check-in` first.

2. **Parse each element's data.** For each element section (delimited by `### <name> (<ref>)` headings), extract:
   - `api_id` — from the `**API ID:**` metadata line
   - `name` and `ref` — from the section heading
   - Check-in body — the rendered text between `<!-- check-in body -->` and `<!-- optional updates -->` markers. **Convert to HTML before submitting:** replace `**text**` with `<b>text</b>` and blank lines / line breaks with `<br>`. This becomes the `comment` param in the API call and the Notion `Summary`.
   - `new_current_value` — from `**New Current Value:**` (integer, optional)
   - `new_confidence` — from `**New Confidence:**` (optional, map to status ID)

3. **Skip elements with no check-in.** If the check-in body has no meaningful content (Progress update and Risks are both empty), skip the element entirely.

4. **Discover accountId.** On the first submit, fetch any element owned by James to discover the account ID:
   - Run `python3 connectors/oboard/client.py get-element --element-id <first-element-api-id>`
   - Extract `users[0].accountId` (or `users[0].id`) from the response
   - Use this same accountId for all check-ins in this batch
   - Note: the client.py `check-in` command does this automatically if `--account-id` is omitted, but doing it once here avoids repeated lookups

5. **Confirm with the user before submitting:**
   ```
   Will submit check-ins for N elements (accountId: <id>):
   - OM-16562: UK Rail Retail Licence renewal — comment: "CW8 / 🟡 / Assertis testing..."
   - OM-17614: New NLC setup for LNER — comment: "CW8 / 🔴 / Awaiting..." + newValue: 10
   Proceed? (y/n)
   ```

6. **Submit each check-in.** For each element with a check-in, run:
   ```bash
   python3 connectors/oboard/client.py check-in --element-id <api_id> --comment "<rendered-body>" [--account-id <id>] [--new-value <int>] [--new-status <int>]
   ```

   **Argument mapping:**
   - `--element-id` → the element's API ID
   - `--comment` → the full rendered check-in body in **HTML format** — use `<b>` for bold and `<br>` for line breaks (Oboard renders HTML, not markdown). Escape any quotes in the comment text.
   - `--account-id` → the discovered accountId (pass explicitly to avoid repeated lookups)
   - `--new-value` → from `**New Current Value:**` if set (integer). Only include for elements whose progress is NOT auto-calculated from Jira sub-items.
   - `--new-status` → if `**New Confidence:**` is set, map the confidence name to an integer. **Mapping TBD** — the integer mapping for newStatus is not yet documented. For now, try mapping via the confidence level IDs from `settings.json`:
     - "On Track" → 1, "Behind" → 2, "At Risk" → 3, "Not started" → 4, "Closed" → 5, "Abandoned" → 6, "Backlog" → 9
     - If the API rejects these values, note the error and inform the user — we may need to experiment.

7. **Report results:**
   ```
   ## Check-in Submit Complete

   **Submitted:** M of N elements
   **Succeeded:** S
   **Failed:** F

   | Element | Ref | Status | Details |
   |---------|-----|--------|---------|
   | UK Rail Retail Licence renewal | OM-16562 | Success | comment posted |
   | New NLC setup for LNER | OM-17614 | Success | comment + newValue: 10 |
   | NRCoT Changes | OM-17617 | Failed | API error: 500 ... |
   ```

8. **Log each check-in to Notion (PTL delivery tasks).** For each successfully submitted check-in, create a log entry in the delivery tasks database via the PTL Notion connector.

   **Database:** Delivery tasks/events — ID from `skills/ptl/databases.json` → `domains.delivery.tasks.id` (`286b51c2-5a44-80b4-89df-ec6690a6d80f`)

   **Property mapping per log entry:**

   | Notion Property | Type | Value | Source |
   |-----------------|------|-------|--------|
   | `Name` | title | `"OKR Check-in CW<week>: <element name> (<ref>)"` | Element heading + week number |
   | `Date` | date | Today's date | `{"start": "2026-02-18"}` |
   | `Summary` | rich_text | The full rendered check-in body | The text between `<!-- check-in body -->` and `<!-- optional updates -->` |
   | `Created as a...` | select | `"OKR check-in"` | Constant (option exists in DB) |
   | `Check-in status` | select | Traffic light emoji: `"🟢"`, `"🟡"`, or `"🔴"` | Derived from element confidence |
   | `Status` | status | `"Done"` | Constant — the check-in action itself is complete |
   | `Progress integer` | number | `new_current_value` if provided, else omit | From `**New Current Value:**` |

   **Traffic light (`Check-in status`) mapping** — same as `{{status-signal}}`:
   - On Track / Closed → `"🟢"`
   - Behind / At Risk → `"🟡"`
   - Not started / Abandoned / Backlog → `"🔴"`

   **Create the log entry:**
   ```bash
   python3 scripts/ptl/notion_api.py create 286b51c2-5a44-80b4-89df-ec6690a6d80f --props '{
     "Name": "OKR Check-in CW8: UK Rail Retail Licence renewal (OM-16562)",
     "Date": "2026-02-18",
     "Summary": "**CW:** 8\n\n**Status:** 🟡\n\n**Progress update**\nAsseris testing prep underway\n\n**Risks**\nRDG timeline unclear",
     "Created as a...": "OKR check-in",
     "Check-in status": "🟡",
     "Status": "Done",
     "Progress integer": 55
   }'
   ```
   Omit `Progress integer` from the JSON if no `new_current_value` was provided.

   **Also update the local cache.** After creating each Notion page, add it to the local `cache/ptl/delivery-tasks.json` → `items` dict so it appears in PTL summaries immediately. Use the page ID from the API response as the key.

   **Report Notion logging results alongside the Oboard results:**
   ```
   ### Notion Log Entries

   | Element | Ref | Notion Status | Progress | Notion Page |
   |---------|-----|---------------|----------|-------------|
   | UK Rail Retail Licence renewal | OM-16562 | Created | 55 | [link] |
   | New NLC setup for LNER | OM-17614 | Created | — | [link] |
   | NRCoT Changes | OM-17617 | Skipped | — | (Oboard submit failed) |
   ```

9. **Refresh local OKR data.** After successful submissions, trigger a mini-rebuild to update `context/current-okrs.md` with the new values:
   - For each successfully updated element, run `python3 connectors/oboard/client.py get-element --element-id <api_id>` to fetch the updated state
   - Update the corresponding rows in `context/current-okrs.md` with new grade, confidence, and current value
   - Report: "Local OKR data refreshed with M updated elements."

   If all submissions failed, skip the refresh and suggest the user check API connectivity.

---

### Step 3: Save state

After every operation that modifies data:
1. Write updated `context/current-okrs.md` (if rebuild or check-in submit).
2. Write updated `cache/okr/progress-history.md` (if rebuild or history snapshot).
3. Write updated `cache/okr/index.json` with timestamps and counts.
4. Write updated `cache/ptl/delivery-tasks.json` (if check-in submit created Notion log entries).

---

## Important Notes

- **API calls are expensive** — prefer reading from local markdown (`context/current-okrs.md`) for status/coverage/history. Only `rebuild` calls the API.
- **Rebuild overwrites** — the rebuild operation completely regenerates `context/current-okrs.md`. Any manual edits will be lost. The user should make manual corrections (like confidence notes or check-in flags) after each rebuild.
- **History is append-only** — never delete rows from `cache/okr/progress-history.md`. Each rebuild adds a snapshot.
- **Check-in flags default to true** — after rebuild, the user must review and set `false` for items they don't own or don't want to check in on.
- **Check-in creates Notion log entries** — each submitted check-in also creates a delivery tasks log entry in Notion with the rendered body, traffic light status, and progress value.
- **Depth limit** — when recursing nested children, stop at depth 3 to avoid excessive API calls.
- **Jira issues (typeId=5) are leaf nodes** — never recurse into them.
- **Coverage reads delivery-projects.json read-only** — this skill never writes to the PTL data files (except delivery-tasks.json during check-in).
