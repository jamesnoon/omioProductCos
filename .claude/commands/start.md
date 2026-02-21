# Start — Morning Briefing

You are running the **start** skill for James Noon. This is the first thing James runs when he sits down at his computer. It pulls fresh data, triages his inbox, summarises his calendar, and gives him a clear picture of the day ahead.

**Architecture:** This skill is an orchestrator. It delegates to other skills by reading their definitions and following their instructions. Business logic lives in the individual skill files — this file only defines *what to run*, *in what order*, and *any overrides* specific to the morning briefing context.

If a referenced skill's instructions change, this skill automatically picks up those changes.

## Instructions

Work through each section sequentially. Present each section's output as you go — do NOT wait until all sections are complete. If any section fails, report the error inline and continue with the rest.

---

### Step 0: Establish session context

1. Read `context/current-okrs.md` for strategic priorities.
2. Read `context/sprint-context.md` for current sprint state.
3. Read `context/stakeholder-map.md` for VIP sender list and relationship context.
4. Read `skills/ptl/databases.json` for Notion database IDs.
5. Read `skills/ptl/settings.json` for PTL preferences.
6. Read `skills/stakeholders/settings.json` for stakeholder aliases.
7. Read `cache/ptl/index.json` for last sync timestamps.

Note the current date and day of the week. Flag if it's a Monday (week start), Friday (week end), or if any known meetings/ceremonies are today (e.g. sprint planning, weekly update).

Output a one-line session header:
```
# Good morning — [Day], [Date]
```

---

### Section 1: Email Triage

**Source of truth:** `.claude/commands/email-triage.md`

Read and follow the email-triage skill definition, executing Steps 0 through 6.

**Overrides for start context:**
- **Archive rules are pre-approved.** Skip the confirmation prompt in Step 3 — apply matching archive rules immediately and report what was archived.
- **Use metadata-only email fetch.** When calling `get_gmail_messages_content_batch`, use `format: "metadata"` to keep responses lean and fast.
- **Use the condensed output format below** instead of the full triage output from Step 6.

**Output format:**
```
## 📧 Email — [X] in inbox | [Y] archived | Health: [Score]/100

### 🔴 Urgent ([N])
- **[Subject]** — [Sender] | [Why urgent] | [Suggested action]

### 🟠 High ([N])
- **[Subject]** — [Sender] | [Key point]

### 🟡 Medium ([N])
- **[Subject]** — [Sender] | [One-liner]

### 🟢 Low ([N])
- **[Subject]** — [Sender] | [One-liner]

📁 Archived [Y] messages: [list which rules fired]
```

Omit empty priority sections. Keep to one line per email.

---

### Section 2: Calendar

This section is native to the start skill (no separate calendar skill exists yet).

1. Use `python3 scripts/google_workspace_api.py get-events --date <today YYYY-MM-DD> --days 1` to fetch today's events from James's calendar.
2. Use `python3 scripts/google_workspace_api.py get-events --date <tomorrow YYYY-MM-DD> --days 1` to fetch tomorrow's events for a look-ahead.
3. For each event, note: time, title, attendees (highlight VIP stakeholders from stakeholder map), location/link.

**Output format:**
```
## 📅 Calendar — [Day], [Date]

| Time | Event | With | Notes |
|------|-------|------|-------|
| 09:00–09:30 | 1:1 with Friedrich | Friedrich Politz ⭐ | Weekly sync |
| 10:00–10:30 | Standup | UK Coverage team | — |
| ... | ... | ... | ... |

### Tomorrow ([Day])
- [Time] [Event] — [Key attendees]
```

Flag any VIP meetings with ⭐. Flag any back-to-back blocks or gaps. If the calendar is empty, say so.

---

### Section 3: Project Sync & PTL Summary

**Source of truth:** `.claude/commands/ptl.md`

Execute two PTL operations in sequence:

1. **PULL** — Read and follow the PULL operation from the ptl skill definition. This syncs all registered Notion databases to local cache.

2. **SUMMARY** — Read and follow the SUMMARY operation from the ptl skill definition. This produces the cross-domain overview.

**Overrides for start context:**
- **No confirmation prompts.** Pull runs automatically — don't ask before syncing.
- **Use the condensed output format below** instead of the full PTL summary format.
- **Emphasise delivery domain.** Show full detail for delivery projects; other domains get a one-line count.

**Output format:**
```
## 📊 Projects & Tasks

**Sync:** Pulled [X] databases, [Y] new/updated items.

### Active Delivery Projects ([N])
| Project | Status | Flag |
|---------|--------|------|
| Benerail 423 errors | In progress | 🔥 Ops/KTLO |
| ... | ... | ... |

### Actions Due
- 🔴 **Overdue:** [list]
- 📅 **Today:** [list]
- 📆 **This week:** [list]

### Other Domains
- **Carriers:** [X] active projects, [Y] open tasks
- **Industry:** [X] active projects, [Y] open tasks
- **Personal:** [X] open tasks

⚠️ [N] pending changes not yet pushed to Notion.
```

---

### Section 4: Stakeholders (stub)

**Source of truth:** `.claude/commands/stakeholders.md`

_Placeholder — will be implemented to run the stakeholders `health` operation, checking for stale relationships, flagging upcoming 1:1s, and surfacing any "waiting on James" items._

Output:
```
## 👥 Stakeholders
_Health check not yet implemented. Use `/stakeholders health` to check manually._
```

---

### Section 5: Day Summary

Combine insights from all preceding sections into a brief priorities list:

```
## 🎯 Today's Priorities

1. [Most urgent action — derived from emails, calendar, or tasks]
2. [Second priority]
3. [Third priority]

💡 [Any observation — e.g. "Heavy meeting day, protect focus time for X" or "Quiet calendar — good day to push on Y"]
```

Limit to 3–5 priorities. Base these on:
- Urgent/high emails requiring action
- Calendar events requiring prep
- Overdue or due-today tasks
- Sprint context and OKR priorities
- Ops/KTLO items

---

### Section 6: Daily Summary

**Source of truth:** `.claude/commands/daily-summary.md`

Execute the OPEN operation from the daily-summary skill, passing condensed briefing content from Sections 1-5.

**Overrides for start context:**
- **No confirmation prompts.** Create the entry and write blocks automatically.
- **Condensed format.** Each section compressed to key metrics + top items only (not the full terminal output).
- **Skip re-read of settings.** The database ID is already loaded from Step 0 via `skills/ptl/databases.json` (key: `dailySummaries`).

**How to pass briefing content:**
After Sections 1-5 complete, compile a condensed version of each section's output:
- **Email:** Inbox count, archived count, health score. List urgent subjects only.
- **Calendar:** Event count, VIP meetings with times.
- **Projects:** DBs synced, active delivery count, overdue counts, pending changes.
- **Priorities:** The numbered priority list from Section 5.

Then follow the OPEN operation steps from daily-summary.md, using this condensed content for the briefing blocks.

**Output format:**
```
## Daily Summary
Wrote morning briefing to [date]. [Notion URL]
```

If the entry already exists:
```
## Daily Summary
Already open for [date] — morning briefing exists. [Notion URL]
```

---

## Important Notes

- **This is an orchestrator, not a logic owner.** If you need to understand how email scoring works, read `email-triage.md`. If you need PTL pull mechanics, read `ptl.md`. Don't invent logic here — follow the source skills.
- **Speed matters.** This skill runs first thing — keep it fast.
- **Present output progressively.** Show each section as it completes.
- **If any section fails, continue with the rest.** Report the error inline and move on.
- **Save all state.** Email triage state, PTL index, and cache files should all be updated so subsequent skill calls during the day work from fresh data.
