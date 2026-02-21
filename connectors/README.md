# Connectors

Data source integrations for the UK Rail PM Assistant. Each connector is an MCP server that Claude Code can call to pull live information.

## Quick Start

1. Copy `.env.example` to `.env` and fill in your credentials
2. Each connector runs as an MCP server — see individual READMEs for setup
3. MCP servers are configured in your Claude Code settings (`.claude/settings.json` or equivalent)

## Connectors

| Connector | Directory | MCP Server | Status |
|-----------|-----------|------------|--------|
| Jira + Confluence | `atlassian/` | Atlassian Rovo MCP / `mcp-atlassian` | Ready |
| Notion | `notion/` | `@notionhq/notion-mcp-server` | Ready |
| BigQuery | `bigquery/` | `mcp-bigquery-server` | Ready |
| Google Drive | `google-drive/` | `mcp-google-drive` | Ready |
| Google Cloud Storage | `google-cloud-storage/` | `mcp-server-gcs` | Ready |
| Google Workspace | `google-workspace/` | `google-workspace-mcp` | Ready |
| Slack | `slack/` | `@anthropic/mcp-slack` | Ready |
| Deepnote | `deepnote/` | Custom (REST API) | Deferred |

## Credential Management

All secrets are stored in `.env` at the project root (git-ignored). See `.env.example` for the template.
