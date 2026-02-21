# Google Workspace Connector (Gmail + Calendar)

Provides access to Gmail and Google Calendar for communication and scheduling context.

**Implementation:** Direct REST API calls via `scripts/google_workspace_api.py` (stdlib `urllib` only). The MCP server (`workspace-mcp`) has been disabled — the REST script is more reliable and avoids long-running process issues.

## Setup

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (e.g. "PM Assistant") or use an existing one

### 2. Enable APIs

Click these links to enable each API in your project:
- [Enable Gmail API](https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com)
- [Enable Google Calendar API](https://console.cloud.google.com/flows/enableapi?apiid=calendar-json.googleapis.com)

### 3. Configure OAuth Consent Screen

1. Go to **APIs & Services → OAuth consent screen**
2. Choose **Internal** (if using a Google Workspace org) or **External**
3. Set app name, support email, and developer contact
4. Add scopes: Gmail readonly/modify, Calendar readonly/events
5. Add your email as a test user (if External)

### 4. Create OAuth Credentials

1. Go to **APIs & Services → Credentials**
2. Click **Create Credentials → OAuth client ID**
3. Application type: **Desktop app**
4. Note the **Client ID** and **Client Secret**

### 5. Set Environment Variables

Add to `.env` (see `.env.example`):

```
GOOGLE_OAUTH_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=your-client-secret
GOOGLE_REFRESH_TOKEN=your-refresh-token
```

The refresh token can be obtained from `~/.google_workspace_mcp/credentials/` if you previously used the MCP server, or by running a one-time OAuth flow.

### 6. Verify

```bash
python3 scripts/google_workspace_api.py auth
# → {"status": "ok", "email": "...", "name": "..."}
```

## Available Commands

```bash
# Auth
python3 scripts/google_workspace_api.py auth

# Gmail
python3 scripts/google_workspace_api.py search-messages 'in:inbox'
python3 scripts/google_workspace_api.py get-messages '<id1>,<id2>' --format metadata
python3 scripts/google_workspace_api.py get-messages '<id>' --format full
python3 scripts/google_workspace_api.py modify-labels '<id1>,<id2>' --remove INBOX
python3 scripts/google_workspace_api.py get-thread '<threadId>'

# Calendar
python3 scripts/google_workspace_api.py get-events --date 2026-02-21 --days 2
```

All commands output JSON to stdout.

## Project Plan Phase

- **Phase 3:** Calendar/email for stakeholder management
