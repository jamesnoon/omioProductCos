# Oboard Check-in API Specification

## Endpoint

```
POST {{baseUrl}}/api/v1/checkin
```

Note: v1 only — there is no v3 for this resource.

## Parameters

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `elementId` | integer | Yes | Oboard element ID to check in |
| `checkinDate` | string | Yes | ISO date format: `"2025-12-01T00:00:00.000Z"` |
| `accountId` | string | Yes | User account ID (discover from element ownership — see below) |
| `comment` | string | Yes | Rendered check-in body (the populated template) |
| `newValue` | integer | No | New progress value — only when NOT auto-calculated from Jira sub-items |
| `newStatus` | integer | No | New status value — only when NOT auto-calculated from Jira sub-items |

## Account ID Discovery

The `accountId` is not stored locally. To discover it:
1. Fetch any element owned by James Noon: `python3 connectors/oboard/client.py get-element --element-id <known-id>`
2. In the response, look at `users[0].accountId` (or similar user identifier field)
3. Cache this value in `skills/okr/settings.json` once discovered

## newValue / newStatus

These two optional params control progress and status:
- **Only applicable** when the element's progress is NOT automatically derived from Jira sub-items
- Both are integers — exact mapping TBD (needs experimentation)
- If the element has Jira sub-items contributing to its grade, omit these params (API may reject or ignore them)

## Example Request

```json
{
  "elementId": 2787918,
  "checkinDate": "2026-02-18T00:00:00.000Z",
  "accountId": "<discovered-account-id>",
  "comment": "**CW:** 8\n\n**Status:** 🟡\n\n**Progress update**\nAsseris testing prep underway\n\n**Risks**\nRDG timeline unclear",
  "newValue": 55,
  "newStatus": 2
}
```

## Notes

- The `comment` field contains the full rendered template (not just a short note)
- `checkinDate` should be set to today's date at midnight UTC
- `newValue` and `newStatus` integer mappings are not documented — requires experimentation
