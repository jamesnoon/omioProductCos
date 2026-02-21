# Oboard OKR Connector

REST API client for [Oboard](https://oboard.io), used to read and update OKRs.

**API Base URL:** `https://backend.okr-api.com/api/v1` (read/update operations), `https://backend.okr-api.com/api/v3` (create operations)
**Auth:** `API-Token` header

## Setup

### 1. Get API Token

1. Open the Oboard / OKR for Jira app
2. Go to **Settings → API**
3. Generate a new API token
4. Copy and store it — it won't be shown again

### 2. Configure Environment

Add to `.env` at project root:

```
OBOARD_API_TOKEN=your-api-token
OBOARD_BASE_URL=https://backend.okr-api.com/api/v3
```

## Usage

The connector provides a Python client that can be called from Claude Code:

```bash
# List objectives you're involved in
python3 connectors/oboard/client.py objectives

# List key results for a specific objective
python3 connectors/oboard/client.py key-results --objective-id <id>

# List available time intervals (half-year periods)
python3 connectors/oboard/client.py intervals

# Update a key result's progress
python3 connectors/oboard/client.py update-kr --kr-id <id> --current-value <value>

# Add a Jira issue under an OKR element (Objective, KR, etc.)
python3 connectors/oboard/client.py add-jira --parent-id <id> --jira-issue-ids UKI-4819

# Add multiple Jira issues at once
python3 connectors/oboard/client.py add-jira --parent-id <id> --jira-issue-ids UKI-4819,UKI-4820

# Create a generic child element (e.g. a new KR under an Objective)
python3 connectors/oboard/client.py create-element --parent-id <id> --name "Element name"

# Fetch a single element by ID (returns full JSON)
python3 connectors/oboard/client.py get-element --element-id <id>

# Fetch all children of a parent element (nested hierarchy)
python3 connectors/oboard/client.py get-nested --parent-id <id>

# Submit a check-in for an OKR element (account ID auto-discovered)
python3 connectors/oboard/client.py check-in --element-id <id> --comment "**CW:** 8\n**Status:** 🟢\n..."

# Submit with explicit newValue/newStatus (non-Jira-driven elements only)
python3 connectors/oboard/client.py check-in --element-id <id> --comment "..." --new-value 55 --new-status 2

# Progress history for an element (stub — not yet implemented)
python3 connectors/oboard/client.py progress-history --element-id <id>
```

## Available Operations

| Operation | Purpose |
|-----------|---------|
| List objectives | Pull OKRs you're involved in |
| List key results | Get KRs for a specific objective |
| List intervals | View time periods (half-year cycles) |
| Update KR progress | Weekly status updates on key results |
| Update objective status | Change objective status/confidence |
| Add Jira issue | Add Jira issue(s) as child elements under an Objective or KR |
| Create element | Create a generic child element (KR, Objective, etc.) under a parent |
| Get element | Fetch a single element by ID (full JSON, used by OKR rebuild) |
| Get nested | Fetch all children of a parent element (v3 nested endpoint) |
| Check-in | Submit a check-in update (current value, confidence, comment) for an element |
| Progress history | Fetch progress history for an element (stub — API endpoint TBD) |

## Add Jira Issue — API Details

The `add-jira` command uses **POST `/api/v3/elements`** (note: v3, not v1).

### How Jira issues work in Oboard

Jira issues in Oboard are **child elements** in the hierarchy, not a property of the parent.
They have their own dedicated level (`levelId: 7859`, `levelName: "Jira issue"`) and type (`typeId: 5`).

When you "add a Jira" to a KR, you're creating a child element that:
- References the Jira issue via `jiraIssueId`
- Has `typeId: 5` and `fieldTypeId: 5`
- Uses `levelId: 7859` ("Jira issue" level)
- Has `null` values for `originalValue`, `currentValue`, `targetValue`
- Has `contribute: true` so Jira progress feeds into parent grade
- Auto-resolves `issueType` and `jiraStatus` from Jira

### Payload for adding a Jira issue

```json
{
  "workspaceId": 2594,         // inherited from parent
  "intervalId": 131590,        // inherited from parent
  "levelId": 7859,             // "Jira issue" level — always this value
  "name": "UKI-4819 ...",      // convention: "{KEY} {summary}"
  "parentId": 3018322,         // the parent element ID
  "jiraIssueIds": ["UKI-4819"],
  "fieldTypeId": 5,            // Jira issue type
  "users": [],                 // required but empty
  "groups": [],                // required but empty
  "originalValue": null,       // null for Jira issues
  "currentValue": null,        // null for Jira issues
  "targetValue": null,         // null for Jira issues
  "gradeMode": 1,
  "contribute": true,
  "labelIds": [],
  "customFields": {}
}
```

### Checking linked Jiras on an element

Use the nested endpoint to see all children (including Jira issues):

```
GET /api/v3/elements/nested?parentId={elementId}
```

### Key difference: add-jira vs create-element

| | `add-jira` | `create-element` |
|---|---|---|
| Purpose | Link Jira issues to an element | Create generic OKR elements |
| `levelId` | Always `7859` (Jira issue) | Inherited from parent |
| `typeId` | `5` (Jira issue) | Depends on level |
| Values | `null` (Jira-driven progress) | `0/0/100` (manual progress) |
| `contribute` | `true` by default | `false` by default |

## Create Element — API Details

The `create-element` command also uses **POST `/api/v3/elements`**.

Use this to create generic OKR elements (Objectives, KRs, etc.) — not for linking Jira issues.

### Required fields (enforced by API)

| Field | Type | Notes |
|-------|------|-------|
| `workspaceId` | integer | Auto-inherited from parent |
| `intervalId` | integer | Auto-inherited from parent |
| `levelId` | integer | Auto-inherited from parent |
| `name` | string | Element name |
| `users` | array | Must be present (can be `[]`) |
| `groups` | array | Must be present (can be `[]`) |
| `originalValue` | number | Must be present (defaults to `0`) |

### Key optional fields

| Field | Type | Notes |
|-------|------|-------|
| `parentId` | integer | Parent element ID |
| `jiraIssueIds` | array[string] | Jira issue keys, e.g. `["UKI-4819"]` |
| `fieldTypeId` | integer | `1`: Objective, `4`: Key result, `5`: Jira issue |
| `contribute` | boolean | Whether grade contributes to parent (default: false) |
| `confidenceLevelId` | integer | `1`: On Track, `2`: Behind, `3`: At Risk, `4`: Not started, `5`: Closed, `6`: Abandoned, `9`: Backlog |
| `targetValue` | number | Target grade value (default: 100) |
| `dueDate` | string | Format: `yyyy-MM-dd'T'HH:mm:ss.SSSX` |

## Workspace Reference

| Key | Value |
|-----|-------|
| Omio OKRs workspace ID | `2594` |
| H1 2026 interval ID | `131590` |
| Key result level ID | `7857` |
| Jira issue level ID | `7859` |

## API Documentation

- **Internal docs (Postman):** https://documenter.getpostman.com/view/28910536/2sA2xiVrnC#intro
- **Full API collection:** https://documenter.getpostman.com/view/28910536/2sA2xiVrnC

## Weekly Update Workflow

1. Pull current OKRs and their KR progress
2. Review each KR's current vs target value
3. Update progress for each KR
4. Add status comments where needed
