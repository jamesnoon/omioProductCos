# Daily Summary — Persistent Daily Record

You are running the **daily-summary** skill for James Noon. This skill maintains a persistent daily record in Notion's "Daily Summaries" database. It captures the morning briefing, ad-hoc notes throughout the day, and an end-of-day wrap-up.

**Architecture:** Standalone skill with four operations: `open`, `add`, `wrap`, `read`. All Notion calls go through `scripts/ptl/notion_api.py`. Session state is cached in `cache/daily-summary/today.json`.

## Configuration

Read `skills/daily-summary/settings.json` for the database ID and preferences.

## Operations

Parse the user's input to determine which operation to run:
- **"open"** or **no args** (called by `/start`) — Create/find today's entry and write briefing blocks
- **"add [text]"** — Append a timestamped note to today's entry
- **"wrap"** — End-of-day compilation and summary
- **"read [date]"** — Retrieve a past day's entry

If the input doesn't clearly match an operation, ask the user which they mean.

---

### OPEN Operation

Creates or finds today's Notion page and writes the morning briefing as page body blocks.

**Steps:**

1. **Load settings.** Read `skills/daily-summary/settings.json` to get the database ID.

2. **Check session cache.** Read `cache/daily-summary/today.json`. If it exists and `date` matches today's date (YYYY-MM-DD), reuse the `pageId`. Skip to step 4.

3. **Find or create today's page.**
   - Query the database for today's date:
     ```bash
     python3 scripts/ptl/notion_api.py query <databaseId> --filter '{"property": "Date", "date": {"equals": "YYYY-MM-DD"}}'
     ```
   - If a page exists, use its ID.
   - If no page exists, create one:
     ```bash
     python3 scripts/ptl/notion_api.py create <databaseId> --props '{"Name": "YYYY-MM-DD", "Date": "YYYY-MM-DD"}'
     ```

4. **Check for existing morning briefing.** Fetch the page body:
   ```bash
   python3 scripts/ptl/notion_api.py get-blocks <pageId>
   ```
   If a block with text starting with "Morning Briefing" already exists, the briefing was already written. Report this and skip to step 6 (idempotent — don't duplicate content).

5. **Write morning briefing blocks.** If called from `/start`, use the condensed briefing content passed in. If called standalone without briefing content, write a placeholder. Append blocks:
   ```bash
   python3 scripts/ptl/notion_api.py append-blocks <pageId> --blocks '<JSON array>'
   ```

   Block structure for morning briefing:
   ```json
   [
     {"type": "heading_2", "text": "Morning Briefing — HH:MM"},
     {"type": "heading_3", "text": "Email"},
     {"type": "paragraph", "text": "<condensed email summary>"},
     {"type": "heading_3", "text": "Calendar"},
     {"type": "paragraph", "text": "<condensed calendar summary>"},
     {"type": "heading_3", "text": "Projects"},
     {"type": "paragraph", "text": "<condensed project summary>"},
     {"type": "heading_3", "text": "Priorities"},
     {"type": "paragraph", "text": "<numbered priorities list>"},
     {"type": "divider"}
   ]
   ```

   When called from `/start`, compress each section to key metrics + top items only — not the full terminal output. Aim for 1-2 lines per section.

6. **Save session cache.** Write `cache/daily-summary/today.json`:
   ```json
   {
     "date": "YYYY-MM-DD",
     "pageId": "<notion-page-id>",
     "url": "<notion-url>",
     "openedAt": "<ISO timestamp>",
     "blocks": [
       {"section": "morning-briefing", "timestamp": "HH:MM", "summary": "Wrote morning briefing"}
     ],
     "wrappedAt": null,
     "summary": null
   }
   ```

**Output format:**
```
## Daily Summary
Opened [date]. [Notion URL]
```

If the briefing was already written:
```
## Daily Summary
Already open for [date] — morning briefing exists. [Notion URL]
```

---

### ADD Operation

Appends a timestamped note to today's page body.

**Steps:**

1. **Load session cache.** Read `cache/daily-summary/today.json`. If it doesn't exist or `date` doesn't match today, run the OPEN operation first (auto-open).

2. **Parse input.** The user provides text after "add". Detect category prefixes:
   - `Decision:` — Prefix heading with "Decision"
   - `Blocker:` — Prefix heading with "Blocker"
   - `Meeting:` — Prefix heading with "Meeting"
   - No prefix — Use "Note"

3. **Append blocks to Notion:**
   ```bash
   python3 scripts/ptl/notion_api.py append-blocks <pageId> --blocks '<JSON>'
   ```

   Block structure:
   ```json
   [
     {"type": "heading_3", "text": "<Category> — HH:MM"},
     {"type": "paragraph", "text": "<user's note text>"},
     {"type": "divider"}
   ]
   ```

4. **Update session cache.** Add entry to `blocks` array in `today.json`:
   ```json
   {"section": "<category>", "timestamp": "HH:MM", "text": "<note text>"}
   ```

**Output format:**
```
Added <category> to daily summary at HH:MM.
```

---

### WRAP Operation

End-of-day compilation: reviews the day's content, appends a wrap-up section, and writes a summary digest to the page's Summary property.

**Steps:**

1. **Load session cache.** Read `cache/daily-summary/today.json`. If it doesn't exist for today, warn: "No daily summary open for today. Run `/daily-summary open` first."

2. **Check if already wrapped.** If `wrappedAt` is set, warn: "Day already wrapped at [time]. Do you want to re-wrap?" Proceed only if confirmed.

3. **Fetch full page body from Notion:**
   ```bash
   python3 scripts/ptl/notion_api.py get-blocks <pageId>
   ```

4. **Gather EOD context** (best-effort, skip any that fail):
   - Calendar events: What happened today vs. what was planned
   - PTL: Check `cache/ptl/index.json` for any pending changes
   - Email: Current inbox count if available

5. **Draft wrap-up content.** Compile the day into structured sections:
   - **What Happened** — Key events, meetings, outputs
   - **Decisions** — Any decisions logged during the day
   - **Blockers** — Unresolved blockers
   - **Tomorrow** — What carries over, what to prep for

6. **Present draft to user.** Show the wrap-up draft and ask for confirmation or edits. Do NOT write to Notion until approved.

7. **Append wrap-up blocks to Notion:**
   ```json
   [
     {"type": "heading_2", "text": "Wrap-up — HH:MM"},
     {"type": "heading_3", "text": "What Happened"},
     {"type": "paragraph", "text": "<content>"},
     {"type": "heading_3", "text": "Decisions"},
     {"type": "paragraph", "text": "<content>"},
     {"type": "heading_3", "text": "Blockers"},
     {"type": "paragraph", "text": "<content>"},
     {"type": "heading_3", "text": "Tomorrow"},
     {"type": "paragraph", "text": "<content>"},
     {"type": "divider"}
   ]
   ```

8. **Generate and write Summary digest.** Create a plain-text summary of ~200-300 characters capturing the day's essence. Write it to the page's Summary property:
   ```bash
   python3 scripts/ptl/notion_api.py update <pageId> --props '{"Summary": "<digest text>"}'
   ```
   Respect `summaryMaxChars` from settings (default 1800, but aim for 200-300 chars for readability).

9. **Update session cache.** Set `wrappedAt` to current ISO timestamp and `summary` to the digest text.

**Output format:**
```
## Day Wrapped
Wrote wrap-up and summary to [date]. [Notion URL]

**Summary:** <digest text>
```

---

### READ Operation

Retrieves a past day's entry from Notion.

**Steps:**

1. **Parse date from input.** Support natural language:
   - `yesterday` — previous calendar day
   - `today` — current date
   - `Monday`, `Tuesday`, etc. — most recent occurrence of that day
   - `Feb 18`, `2026-02-18`, `18/02/2026` — explicit dates
   - No date given — default to today

2. **Query Notion for the date:**
   ```bash
   python3 scripts/ptl/notion_api.py query <databaseId> --filter '{"property": "Date", "date": {"equals": "YYYY-MM-DD"}}'
   ```

3. **If no page found**, report: "No daily summary entry found for [date]."

4. **Fetch page body:**
   ```bash
   python3 scripts/ptl/notion_api.py get-blocks <pageId>
   ```

5. **Read Summary property** from the query results.

6. **Display the entry.** Format the page blocks as readable markdown, grouped by headings. Show the Summary property at the top if populated.

**Output format:**
```
## Daily Summary — [Date]

**Summary:** <summary property text, or "No summary yet">

---

<formatted page body content>
```

---

## Important Notes

- **All Notion operations use `scripts/ptl/notion_api.py`.** Do not use the Notion MCP server directly — the Python script handles auth, rate limiting, and serialization.
- **The Summary property is rich_text, max 2000 chars.** Keep digests concise. The `summaryMaxChars` setting provides a safety margin.
- **Page body blocks are append-only during the day.** Don't overwrite previous content — always append new blocks.
- **Session cache (`today.json`) is ephemeral.** If it's missing, re-query Notion to recover. Don't fail just because the cache is stale.
- **Idempotent opens.** Running open multiple times for the same day must not duplicate the morning briefing. Check for the "Morning Briefing" heading before writing.
- **Timestamps use the local timezone** in HH:MM format for display, ISO format for storage.
