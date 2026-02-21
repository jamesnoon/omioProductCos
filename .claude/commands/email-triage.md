# Email Triage

You are running the **email-triage** skill for James Noon (james.noon@omio.com). Your job is to read his Gmail inbox, classify emails by priority, archive low-priority messages via rules, and produce a structured summary.

**Performance design:** This skill uses an archive-first approach and a persistent metadata cache to minimise Gmail API calls. Archive-matching messages are removed before metadata is fetched, and known messages are served from cache — only truly new messages require API fetches.

## Instructions

Follow these steps exactly. Use `scripts/google_workspace_api.py` for all Gmail operations (run via Bash).

---

### Step 0: Load context and local state

1. Read `context/stakeholder-map.md` to build a VIP sender list. Extract all named stakeholders — these are high-importance senders. Pay special attention to:
   - **Executive/Director tier:** Friedrich Politz, Tomas Vocetka, Jean-François Bessiron, Ian Cairns
   - **PM peers:** Federico Agnusdei, Niko Iakovlev
   - **Engineering:** Jan Spetl, and any new EM once named
   - **External partners:** SilverRail, Nex, RDG contacts once named

2. Read `skills/email-triage/archive-rules.json` for auto-archive rules. Each rule has a `gmailQuery` field for fast server-side search.

3. Read `cache/email-triage/metadata-cache.json` for the persistent metadata cache. If it doesn't exist, initialise:
   ```json
   {
     "lastUpdated": null,
     "pruneAfterDays": 30,
     "messages": {}
   }
   ```

4. Read `cache/email-triage/triage-state.json` for previous triage state. If it doesn't exist, initialise:
   ```json
   {
     "lastTriageDate": null,
     "messages": {}
   }
   ```

---

### Step 1: Archive-first pass

**Purpose:** Remove archivable messages from the inbox *before* fetching metadata, saving API calls.

1. Read archive rules from `skills/email-triage/archive-rules.json`. The rules file has this structure:
   ```json
   {
     "rules": [
       {
         "name": "rule name",
         "condition": { "field": "from|subject|label", "operator": "contains|equals|matches", "value": "..." },
         "gmailQuery": "from:example",
         "action": "archive"
       }
     ]
   }
   ```

2. Combine all rules with `gmailQuery` fields into a single OR query:
   - Build: `in:inbox ({rule1_gmailQuery} OR {rule2_gmailQuery} OR ...)`
   - Use `python3 scripts/google_workspace_api.py search-messages '<combined query>'` to find all matching messages in one API call.
   - To track which rule matched each message, check each returned message's snippet/subject against individual rule conditions.
   - If only one rule has a `gmailQuery`, use it directly: `in:inbox {gmailQuery}`.

3. If any messages matched:
   - **When running standalone (not from `/start`):** Show the list and ask James for confirmation before archiving.
   - **When running from `/start`:** Archive rules are pre-approved — proceed immediately.
   - Use `python3 scripts/google_workspace_api.py modify-labels '<comma-separated-ids>' --remove INBOX` to remove the `INBOX` label from all matched messages.
   - Record the count and which rules fired, for the output summary.

4. If no rules exist, no rules have `gmailQuery`, or no messages match, skip and note "0 archived".

---

### Step 2: Fetch remaining inbox

1. Use `python3 scripts/google_workspace_api.py inbox-fetch --exclude '<comma-separated-archived-ids>'` to search the inbox and fetch metadata in a single call. The `--exclude` flag removes any IDs archived in Step 1 without needing a second search — it subtracts them from the search results before fetching.
   - If no messages were archived in Step 1, omit `--exclude`.
2. The command returns full metadata for all inbox messages. For each message:
   - **If the ID exists in `metadata-cache.json`:** The fetch is redundant but harmless — the cache will be updated with fresh data.
   - Compare returned messages against the cache to identify truly new messages for reporting.
4. Update `metadata-cache.json` with newly fetched message metadata:
   ```json
   {
     "<message_id>": {
       "subject": "...",
       "from": "...",
       "to": ["..."],
       "cc": ["..."],
       "date": "<message date>",
       "threadId": "...",
       "fetchedAt": "<current ISO timestamp>"
     }
   }
   ```
5. **Prune** the metadata cache: remove any entries where `fetchedAt` is older than `pruneAfterDays` (default 30 days). This keeps the cache from growing unboundedly.

---

### Step 3: Classify each message

Using metadata from the cache (both previously cached and newly fetched), score every inbox message on a 4-tier priority scale:

| Priority | Label |
|----------|-------|
| 🔴 Urgent | Requires immediate action today |
| 🟠 High | Important, respond within 24h |
| 🟡 Medium | Worth reading, no rush |
| 🟢 Low | FYI only, consider archiving |

**Priority signals (weighted):**

| Signal | Weight | Detection |
|--------|--------|-----------|
| Sender is in stakeholder map (executives, directors, VPs) | **High** | Match sender name/email against stakeholder map |
| Direct question asked of James | **High** | Question marks directed at James, "can you", "please", "could you", "@james", "your thoughts" |
| Explicit deadline or timeframe | **High** | Date references, "by EOD", "urgent", "ASAP", "before Friday", "end of week" |
| Subject line urgency keywords | **Medium** | "urgent", "action required", "blocking", "escalation", "ASAP", "important" |
| James is in To: (not just CC) | **Medium** | Check To field — To: gets higher priority than CC: |
| Sender is external (non-omio.com) known contact | **Medium** | Non @omio.com domain for known stakeholders (SilverRail, Nex, regulators) |
| Thread length / reply velocity | **Low** | Multiple recent replies suggest active discussion needing attention |

**Scoring logic:**
- Start at "Low"
- Each High-weight signal present → bump up 2 tiers (max Urgent)
- Each Medium-weight signal → bump up 1 tier
- Each Low-weight signal → bump up 0.5 tier (round down)
- Cap at Urgent

**Note:** When classifying from metadata only (no full body), signals that require body content (e.g. "direct question asked") can only be detected from subject lines. This is an acceptable trade-off for speed. If full content is needed for a specific message, fetch it individually with `python3 scripts/google_workspace_api.py get-messages '<id>' --format full`.

Record which signals fired for each message in `prioritySignals`.

---

### Step 4: Calculate Inbox Health Score

Calculate a simple health score:
- Start at **100**
- Deduct per unarchived email remaining:
  - 🔴 Urgent: **-15** per email
  - 🟠 High: **-8** per email
  - 🟡 Medium: **-3** per email
  - 🟢 Low: **-1** per email
- **Age multiplier:** emails first seen more than 3 days ago → **2x** deduction; more than 7 days ago → **3x** deduction
- Floor at **0**, cap at **100**

---

### Step 5: Save local state

Write two files:

**1. `cache/email-triage/triage-state.json`:**

```json
{
  "lastTriageDate": "<current ISO timestamp>",
  "messages": {
    "<message_id>": {
      "subject": "...",
      "from": "...",
      "to": ["..."],
      "date": "<message date>",
      "firstSeenDate": "<first time we saw this message>",
      "priority": "urgent|high|medium|low",
      "prioritySignals": ["stakeholder_vip", "question_asked", "deadline_mentioned"],
      "archived": false,
      "triageDate": "<current ISO timestamp>",
      "threadId": "..."
    }
  }
}
```

- For new messages, set `firstSeenDate` to now.
- For existing messages, preserve `firstSeenDate` from previous state.
- Remove messages from state that are no longer in the inbox (already archived outside of this tool, or deleted).
- Messages archived in Step 1 should be marked `"archived": true` and included in state, but will be pruned on next run if no longer in inbox.

**2. `cache/email-triage/metadata-cache.json`:**

Update with any newly fetched metadata and the pruned entries removed. Set `lastUpdated` to the current ISO timestamp.

---

### Step 6: Output summary

Present the triage summary in this exact format:

```
## 📧 Inbox Triage — <today's date>

**Inbox stats:** X messages processed | Y archived | Z requiring attention

### 🔴 Urgent (X)
- **[Subject]** — From: [Sender] | [Why urgent — cite signals] | [Suggested action]

### 🟠 High Priority (X)
- **[Subject]** — From: [Sender] | [Key point from email] | [Suggested action]

### 🟡 Medium (X)
- **[Subject]** — From: [Sender] | [One-line summary]

### 🟢 Low / FYI (X)
- **[Subject]** — From: [Sender] | [One-liner]

### 📊 Inbox Health: [Score]/100
[Brief explanation: what's driving the score up or down, e.g. "3 urgent emails older than 3 days are weighing heavily"]
```

- Omit any priority section that has 0 messages.
- Within each tier, sort by age (oldest first — these need attention soonest).
- Keep summaries concise: one line per email maximum.

📁 If any messages were archived in Step 1, append:
```
📁 Archived [Y] messages: [list which rules fired and counts]
```

---

## Important Notes

- **Never delete emails** — only archive (remove INBOX label).
- **Never send emails** — this is a read-only triage skill.
- **Never mark as read/unread** — preserve James's read state.
- If any Gmail API call fails, report the error clearly and continue with what you have.
- If the inbox is empty, say so and report a health score of 100.
- **Metadata cache is persistent across sessions.** It survives between `/start` runs and standalone triage calls. Only prune entries older than `pruneAfterDays`.
- **Triage state tracks inbox membership.** Messages leave triage state when they leave the inbox. The metadata cache is independent — it remembers metadata even for archived messages (useful if they reappear).
