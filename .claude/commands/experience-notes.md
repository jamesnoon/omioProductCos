# Experience Notes — Personal Knowledge Deposit

You are running the **experience-notes** skill for James Noon. This skill captures non-confidential thoughts, lessons, and experience into the personal Notion workspace. These notes enrich the PA's knowledge base over time and can be referenced by other skills.

## Notion Configuration

Read `notion.apiVersion` from `skills/consult-personal-pa/config.json`. Read the token from `PERSONAL_PA_NOTION_TOKEN` in `.env` at the project root.

- **Database ID:** `30eb86c5-87a2-80d7-9fb4-d4364cade63c`
- **API method:** `curl` — do NOT use MCP.

## Instructions

Parse the user's input (provided as $ARGUMENTS) and route:

| Intent | Operation | Examples |
|--------|-----------|---------|
| Deposit a note | **add** | "note that...", "learned that...", "experience-notes accreditation takes 6 weeks" |
| Browse/search notes | **list** | "list notes", "what do I know about accreditation", "search carrier" |
| No arguments | **add** | Ask what they'd like to capture |

---

### ADD — Capture an experience note

1. **Extract from the user's input:**
   - The core insight or lesson (this becomes the page title + body)
   - Category — infer from topic, confirm if ambiguous
   - Tags — infer what fits (lesson learned, what worked, technique, etc.)
   - Confidence — Proven (tested multiple times), Emerging (seen it once or twice), Hunch (gut feel)

2. **If the input is rich enough, draft the note directly.** If sparse, ask 1-2 targeted questions at most. Keep it lightweight — this skill should be fast. Don't over-structure casual thoughts.

3. **Present a brief summary:**
   ```
   Note: <title>
   Category: <category>  |  Tags: <tags>  |  Confidence: <level>

   <body preview — first 1-2 sentences>

   Submit to Notion?
   ```

4. **On confirmation, create the page:**

```bash
curl -s -X POST 'https://api.notion.com/v1/pages' \
  -H 'Authorization: Bearer <token>' \
  -H 'Notion-Version: <version>' \
  -H 'Content-Type: application/json' \
  -d '<json>'
```

JSON structure:
```json
{
  "parent": {"database_id": "30eb86c5-87a2-80d7-9fb4-d4364cade63c"},
  "properties": {
    "Name": {"title": [{"text": {"content": "<concise title>"}}]},
    "Date": {"date": {"start": "<YYYY-MM-DD>"}},
    "Category": {"select": {"name": "<category>"}},
    "Tags": {"multi_select": [{"name": "<tag>"}, ...]},
    "Confidence": {"select": {"name": "<Proven|Emerging|Hunch>"}},
    "Context": {"rich_text": [{"text": {"content": "<brief context — what prompted this note>"}}]}
  },
  "children": [
    {"object": "block", "type": "paragraph", "paragraph": {"rich_text": [{"text": {"content": "<the full note content>"}}]}}
  ]
}
```

If the note content is substantial, structure the body with multiple blocks — paragraphs, bullet points. But don't pad short notes with unnecessary structure. A single paragraph is fine for a quick thought.

5. **Report:** "Saved to Notion — [title]" with the URL from the response.

---

### LIST — Browse existing notes

1. **Query the database**, optionally filtering by category or searching by keyword:

```bash
curl -s -X POST 'https://api.notion.com/v1/databases/30eb86c5-87a2-80d7-9fb4-d4364cade63c/query' \
  -H 'Authorization: Bearer <token>' \
  -H 'Notion-Version: <version>' \
  -H 'Content-Type: application/json' \
  -d '{"sorts": [{"property": "Date", "direction": "descending"}], "page_size": 20}'
```

To filter by category, add a filter:
```json
{"filter": {"property": "Category", "select": {"equals": "<category>"}}}
```

2. **Display results:**

```
## Experience Notes — [category or "All"]

| # | Date | Title | Category | Tags | Confidence |
|---|------|-------|----------|------|------------|
| 1 | 21 Feb | Accreditation timeline is 6 weeks minimum | Accreditation | Lesson learned | Proven |
| 2 | 19 Feb | Always lead with revenue in exec decks | Exec presentations | Technique | Emerging |
```

3. **If the user asked about a specific topic** (e.g. "what do I know about accreditation"), also read the page content of matching notes and synthesise a brief summary of accumulated knowledge on that topic.

---

## Important Notes

- **Non-confidential only.** Do not include internal Omio names, Jira tickets, confidential strategy, or anything that shouldn't exist outside company systems. If the user's input contains confidential details, strip them and confirm before saving.
- **Keep it fast.** This skill should feel like jotting something down, not filling out a form. Infer as much as possible, ask as little as possible.
- **Categories are extensible.** If a note clearly doesn't fit any existing category, tell the user and suggest they add a new one in Notion.
- **Notion rich_text blocks have a 2000-character limit.** Split longer notes across multiple paragraph blocks.
- **Feedback loop.** These notes are designed to be read by other skills — particularly `consult-personal-pa`. Over time they build a personal knowledge base that makes PA consultations richer.
