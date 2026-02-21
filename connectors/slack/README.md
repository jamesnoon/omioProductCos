# Slack Connector

Provides access to Slack channels, messages, and threads for team communication context.

## Prerequisites

- Admin or app-install rights on your Slack workspace
- A Slack App with a Bot Token

## Setup

### 1. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Click **Create New App → From scratch**
3. Name it (e.g. "PM Assistant") and select your workspace

### 2. Configure Bot Permissions

Go to **OAuth & Permissions** and add these Bot Token Scopes:
- `channels:history` — Read messages in public channels
- `channels:read` — List channels
- `search:read` — Search messages and files
- `users:read` — View user info

### 3. Install to Workspace

1. Click **Install to Workspace** and authorise
2. Copy the **Bot User OAuth Token** (`xoxb-...`)

### 4. Configure Environment

Add to `.env` at project root:

```
SLACK_BOT_TOKEN=xoxb-your-bot-token
```

### 5. MCP Server

```bash
npx -y @anthropic/mcp-slack
```

## Available Tools

- List channels
- Read channel messages
- Search messages
- Read threads
- Get user information

## Project Plan Phase

- **Phase 3:** Channel context for stakeholder management
