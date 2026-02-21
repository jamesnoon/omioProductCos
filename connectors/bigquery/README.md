# BigQuery Connector

Provides read access to Google BigQuery datasets — Looker datasets, UK Rail domain metrics, and KPIs.

## Prerequisites

- Google Cloud project with BigQuery API enabled
- Service account with `roles/bigquery.user` (or `roles/bigquery.dataViewer` + `roles/bigquery.jobUser`)
- Service account JSON key file

## Setup

### 1. Create Service Account (if not already done)

```bash
# Create service account
gcloud iam service-accounts create pm-assistant \
  --display-name="PM Assistant" \
  --project=YOUR_PROJECT_ID

# Grant BigQuery access
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:pm-assistant@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/bigquery.user"

# Download key
gcloud iam service-accounts keys create path/to/gcp-service-account.json \
  --iam-account=pm-assistant@YOUR_PROJECT_ID.iam.gserviceaccount.com
```

### 2. Configure Environment

Add to `.env` at project root:

```
GCP_PROJECT_ID=your-project-id
GOOGLE_APPLICATION_CREDENTIALS=path/to/gcp-service-account.json
```

### 3. MCP Server

```bash
npx -y mcp-bigquery-server
```

## Available Tools

- List datasets and tables
- Get table schemas
- Execute SQL queries (read-only)
- Dry-run queries for cost estimation

## Project Plan Phase

- **Phase 1:** Metric-linked key results
- **Phase 4:** Expanded domain-specific queries
