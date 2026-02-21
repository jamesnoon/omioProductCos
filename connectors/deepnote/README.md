# Deepnote Connector

Provides access to Deepnote notebooks and analysis outputs.

> **Status: Deferred to Phase 4**
>
> Deepnote's MCP support is still early. This connector will initially use a lightweight
> Python wrapper around the Deepnote REST API.

## Prerequisites

- Deepnote account with API access
- Deepnote API key

## Setup

### 1. Get API Key

1. Go to your Deepnote workspace settings
2. Navigate to **Integrations** or **API**
3. Generate an API key

### 2. Configure Environment

Add to `.env` at project root:

```
DEEPNOTE_API_KEY=your-api-key
```

### 3. Connector Script (TBD)

A Python script will be created in this directory to wrap the Deepnote REST API:

```
deepnote/
├── README.md          # This file
├── client.py          # API client
└── requirements.txt   # Python dependencies
```

## Available Data

- List notebooks and projects
- Read notebook outputs (tables, charts)
- Pull analysis results

## Project Plan Phase

- **Phase 4:** Analysis outputs for Data & Insights view
