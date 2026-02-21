# Google Drive Connector

Provides access to Google Docs, Sheets, presentations, and shared files.

## Prerequisites

- Google Cloud project with Google Drive API enabled
- OAuth 2.0 client credentials (Desktop application type)

## Setup

### 1. Enable Drive API

1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/library/drive.googleapis.com)
2. Enable the **Google Drive API**

### 2. Create OAuth Credentials

1. Go to **APIs & Services → Credentials**
2. Click **Create Credentials → OAuth client ID**
3. Application type: **Desktop app**
4. Download the credentials JSON and set `GOOGLE_OAUTH_CLIENT_PATH` in `.env`

### 3. MCP Server

```bash
npx -y mcp-google-drive
```

First run triggers a browser OAuth flow to authorise access.

## Available Tools

- Search files across Drive
- Read Google Docs (converted to Markdown)
- Read Google Sheets (converted to CSV)
- List files in folders
- Access shared drives

## Project Plan Phase

- **Phase 1:** Access Docs and Sheets for OKR data
