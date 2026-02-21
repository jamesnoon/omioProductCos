# Notion Connector

Provides access to Notion databases, pages, and planning data.

## Setup

### 1. Create an Internal Integration

1. Go to [notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click **New Integration**
3. Name it (e.g. "UK Rail PM Assistant")
4. Select your workspace
5. Set capabilities: Read content, Update content, Insert content
6. Copy the **Internal Integration Secret**

### 2. Share Content with the Integration

Pages and databases must be explicitly shared:
- Open the page/database → **...** menu → **Connections** → Add your integration

### 3. Configure Environment

Add to `.env` at project root:

```
OMIO_NOTION_TOKEN=ntn_your-integration-secret
```

### 4. MCP Server

```bash
npx -y @notionhq/notion-mcp-server
```

## Available Tools

- Search across Notion workspace
- Read page and database content
- Create new pages
- Update existing pages and database entries
- Query database views

## Project Plan Phase

- **Phase 1:** Sync planning data for OKR tracking
