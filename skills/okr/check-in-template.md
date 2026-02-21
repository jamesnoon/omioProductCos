# OKR Check-in Template

<!--
Paste your check-in template format below this comment block.
The skill reads this file and populates placeholders with current OKR data
when generating a check-in draft.

Available placeholders:

Auto-populated from OKR data:

| Placeholder            | Source                          | Example                          |
|------------------------|---------------------------------|----------------------------------|
| {{name}}               | Element name                    | "UK Rail Retail Licence renewal" |
| {{ref}}                | Display ID                      | "OM-16562"                       |
| {{api_id}}             | Oboard element ID               | "2844939"                        |
| {{type}}               | Element type                    | "Key Result" / "Milestone"       |
| {{grade}}              | Current grade %                 | "40.0%"                          |
| {{confidence}}         | Current confidence              | "Behind"                         |
| {{owner}}              | Element owner                   | "James Noon"                     |
| {{target}}             | Target value (KRs only)         | "100%"                           |
| {{current}}            | Current value (KRs only)        | "40.0"                           |
| {{parent_objective}}   | Parent objective name           | "UK Regulatory Compliance"       |
| {{weekNumber}}         | Current ISO week number         | "8"                              |

Auto-derived (skill computes these):

| Placeholder            | Source                          | Example                          |
|------------------------|---------------------------------|----------------------------------|
| {{status-signal}}      | Traffic light from confidence   | "🟢" / "🟡" / "🔴"              |

User fills in:

| Placeholder            | Source                          | Example                          |
|------------------------|---------------------------------|----------------------------------|
| {{comment-general}}    | Progress update text            | "Assertis testing started"       |
| {{comment-risks}}      | Risks/blockers text             | "Delayed pending RDG response"   |
| {{new_current_value}}  | New current value (optional)    | "55.0"                           |
| {{new_confidence}}     | New confidence (optional)       | "Behind"                         |

Status-signal mapping:
  On Track / Closed → 🟢
  Behind / At Risk  → 🟡
  Not started / Abandoned / Backlog → 🔴

Rendering note:
  The template below uses markdown placeholders for readability during drafting.
  On SUBMIT, the skill converts to HTML for Oboard: **bold** → <b>bold</b>,
  line breaks → <br>. Notion Summary also receives the HTML version.

Usage:
  1. Run `/okr check-in` to generate a draft with current values
  2. Edit the draft at cache/okr/check-in-draft.md (fill in comment-general, comment-risks, etc.)
  3. Run `/okr check-in submit` to push updates to Oboard
-->
**CW:** {{weekNumber}}

**Status:** {{status-signal}}

**Progress update**
{{comment-general}}

**Risks**
{{comment-risks}}