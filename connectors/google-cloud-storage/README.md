# Google Cloud Storage Connector

Provides access to GCS buckets and objects — data files, exports, and stored assets.

## Prerequisites

- Google Cloud project with Cloud Storage API enabled
- Service account with `roles/storage.objectViewer` (or `roles/storage.admin` for write access)
- Same service account as BigQuery connector can be used

## Setup

### 1. Grant Storage Access to Service Account

```bash
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:pm-assistant@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
```

### 2. Configure Environment

Uses the same credentials as BigQuery:

```
GOOGLE_APPLICATION_CREDENTIALS=path/to/gcp-service-account.json
```

### 3. MCP Server

```bash
npx -y mcp-server-gcs
```

## Available Tools

- List buckets
- List objects in a bucket
- Read/download objects
- Get object metadata

## Project Plan Phase

- **Phase 4:** Data files and exports for analysis
