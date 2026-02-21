# Atlassian Connector (Jira + Confluence)

Provides access to Jira issues, sprints, epics and Confluence pages via a single MCP server.

## Options

### Option A: Atlassian Rovo MCP (Recommended)

**Prerequisites:** Rovo enabled on your Atlassian Cloud site.

The Rovo MCP server uses OAuth 2.1 — no API tokens needed. Auth happens via browser.

**Setup:**

```bash
npx -y mcp-remote https://your-site.atlassian.net/gateway/api/mcp
```

This triggers a browser-based OAuth flow on first run.

### Option B: Open-Source `mcp-atlassian`

**Prerequisites:** Atlassian API token from https://id.atlassian.com/manage-profile/security/api-tokens

**Environment variables:** (set in `.env` at project root)

```
ATLASSIAN_URL=https://your-site.atlassian.net
ATLASSIAN_USERNAME=your-email@omio.com
ATLASSIAN_API_TOKEN=your-api-token
```

**Setup:**

```bash
npx -y mcp-atlassian
```

## Available Tools

- Search and list Jira issues, epics, sprints
- Create and update Jira issues
- Read sprint burndown and velocity data
- Search and read Confluence pages
- Create and update Confluence pages

## Project Plan Phase

- **Phase 1:** Jira connector for delivery-linked key results
- **Phase 2:** Full Jira sprint data (burndown, velocity)
- **Phase 3:** Confluence for documentation
