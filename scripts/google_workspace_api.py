#!/usr/bin/env python3
"""
Google Workspace API helper (Gmail + Calendar).

Subcommands:
  auth                          Refresh access token, verify it works
  search-messages <query>       Search Gmail, return message IDs + snippets
  get-messages <ids> [--format] Batch-fetch message metadata or full content
  modify-labels <ids> --add/--remove  Add/remove labels (archive = remove INBOX)
  get-thread <threadId>         Get full thread content
  get-events [--date] [--days]  Fetch calendar events

Reads GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
from .env in the project root. Exchanges refresh token for access token via
https://oauth2.googleapis.com/token.

Outputs JSON to stdout.
"""

import argparse
import json
import os
import sys
import time
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"
CALENDAR_BASE = "https://www.googleapis.com/calendar/v3"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"
RATE_LIMIT_DELAY = 0.02  # 20ms between requests (Gmail quota: 250 req/s)
MAX_RESULTS_DEFAULT = 50

# In-memory token cache
_access_token = None
_token_expiry = 0


def load_env():
    """Load Google OAuth credentials from .env file."""
    env_path = Path(__file__).resolve().parents[1] / ".env"
    values = {}
    keys = ("GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN")

    if env_path.exists():
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                for key in keys:
                    if line.startswith(f"{key}="):
                        values[key] = line.split("=", 1)[1].strip().strip('"').strip("'")

    # Fall back to environment variables
    for key in keys:
        if key not in values:
            val = os.environ.get(key)
            if val:
                values[key] = val

    missing = [k for k in keys if k not in values or not values[k]]
    if missing:
        print(json.dumps({"error": "Missing credentials", "missing": missing}))
        sys.exit(1)

    return values


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def get_access_token():
    """Get a valid access token, refreshing if needed."""
    global _access_token, _token_expiry

    if _access_token and time.time() < _token_expiry:
        return _access_token

    env = load_env()
    data = urllib.parse.urlencode({
        "client_id": env["GOOGLE_OAUTH_CLIENT_ID"],
        "client_secret": env["GOOGLE_OAUTH_CLIENT_SECRET"],
        "refresh_token": env["GOOGLE_REFRESH_TOKEN"],
        "grant_type": "refresh_token",
    }).encode("utf-8")

    req = urllib.request.Request(TOKEN_URL, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")

    try:
        with urllib.request.urlopen(req) as resp:
            result = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8") if e.fp else ""
        print(json.dumps({"error": f"Token refresh failed: HTTP {e.code}", "message": body}))
        sys.exit(1)
    except urllib.error.URLError as e:
        print(json.dumps({"error": "Token refresh failed", "message": str(e.reason)}))
        sys.exit(1)

    _access_token = result["access_token"]
    _token_expiry = time.time() + result.get("expires_in", 3600) - 60  # 1 min buffer
    return _access_token


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------

def api_request(method, url, body=None, retries=3):
    """Make an authenticated request to a Google API."""
    headers = {
        "Authorization": f"Bearer {get_access_token()}",
        "Content-Type": "application/json",
    }

    data = json.dumps(body).encode("utf-8") if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)

    for attempt in range(retries):
        try:
            time.sleep(RATE_LIMIT_DELAY)
            with urllib.request.urlopen(req) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            error_body = e.read().decode("utf-8") if e.fp else ""
            if e.code == 429 and attempt < retries - 1:
                retry_after = float(e.headers.get("Retry-After", 2))
                time.sleep(retry_after)
                continue
            if e.code == 401 and attempt < retries - 1:
                # Token might have expired between check and use
                global _access_token, _token_expiry
                _access_token = None
                _token_expiry = 0
                continue
            return {"error": f"HTTP {e.code}", "message": error_body}
        except urllib.error.URLError as e:
            if attempt < retries - 1:
                time.sleep(1)
                continue
            return {"error": "Connection failed", "message": str(e.reason)}

    return {"error": "Max retries exceeded"}


# ---------------------------------------------------------------------------
# Gmail helpers
# ---------------------------------------------------------------------------

def extract_header(headers, name):
    """Extract a header value from Gmail message headers list."""
    name_lower = name.lower()
    for h in headers:
        if h.get("name", "").lower() == name_lower:
            return h.get("value", "")
    return ""


def parse_message_metadata(msg):
    """Extract useful fields from a Gmail message API response."""
    headers = msg.get("payload", {}).get("headers", [])
    return {
        "id": msg.get("id", ""),
        "threadId": msg.get("threadId", ""),
        "snippet": msg.get("snippet", ""),
        "labelIds": msg.get("labelIds", []),
        "subject": extract_header(headers, "Subject"),
        "from": extract_header(headers, "From"),
        "to": extract_header(headers, "To"),
        "cc": extract_header(headers, "Cc"),
        "date": extract_header(headers, "Date"),
        "internalDate": msg.get("internalDate", ""),
    }


def extract_body_text(payload):
    """Recursively extract plain text body from message payload."""
    mime_type = payload.get("mimeType", "")

    # Direct text/plain part
    if mime_type == "text/plain":
        import base64
        data = payload.get("body", {}).get("data", "")
        if data:
            # URL-safe base64 decode
            padded = data + "=" * (4 - len(data) % 4)
            try:
                return base64.urlsafe_b64decode(padded).decode("utf-8", errors="replace")
            except Exception:
                return ""
        return ""

    # Multipart — recurse into parts
    parts = payload.get("parts", [])
    for part in parts:
        text = extract_body_text(part)
        if text:
            return text

    return ""


def parse_message_full(msg):
    """Extract full content from a Gmail message."""
    result = parse_message_metadata(msg)
    result["body"] = extract_body_text(msg.get("payload", {}))
    return result


# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

def cmd_auth(args):
    """Refresh access token and verify it works."""
    token = get_access_token()

    # Verify by fetching user info
    resp = api_request("GET", USERINFO_URL)
    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    print(json.dumps({
        "status": "ok",
        "email": resp.get("email", ""),
        "name": resp.get("name", ""),
        "token_prefix": token[:20] + "...",
    }, indent=2))


def cmd_search_messages(args):
    """Search Gmail messages."""
    query = args.query
    max_results = args.max_results

    params = urllib.parse.urlencode({
        "q": query,
        "maxResults": max_results,
    })
    url = f"{GMAIL_BASE}/messages?{params}"

    all_messages = []
    page_token = None

    while True:
        page_url = url
        if page_token:
            page_url += f"&pageToken={page_token}"

        resp = api_request("GET", page_url)
        if "error" in resp:
            print(json.dumps(resp, indent=2))
            return

        messages = resp.get("messages", [])
        all_messages.extend(messages)

        page_token = resp.get("nextPageToken")
        if not page_token or len(all_messages) >= max_results:
            break

    # Trim to max_results
    all_messages = all_messages[:max_results]

    print(json.dumps({
        "messages": all_messages,
        "count": len(all_messages),
        "query": query,
    }, indent=2))


def _fetch_one_message(msg_id, fmt):
    """Fetch a single message (for use in thread pool)."""
    params = urllib.parse.urlencode({"format": fmt})
    url = f"{GMAIL_BASE}/messages/{msg_id}?{params}"
    resp = api_request("GET", url)

    if "error" in resp:
        return {"id": msg_id, "error": resp.get("error"), "message": resp.get("message", "")}

    if fmt == "full":
        return parse_message_full(resp)
    return parse_message_metadata(resp)


def cmd_get_messages(args):
    """Batch-fetch message metadata or full content."""
    ids = [i.strip() for i in args.ids.split(",") if i.strip()]
    fmt = args.format  # "metadata" or "full"

    # Use concurrent fetching for batches > 1
    if len(ids) > 1:
        from concurrent.futures import ThreadPoolExecutor, as_completed
        workers = min(len(ids), 10)  # cap at 10 concurrent requests
        results_map = {}

        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {pool.submit(_fetch_one_message, mid, fmt): mid for mid in ids}
            for future in as_completed(futures):
                mid = futures[future]
                results_map[mid] = future.result()

        # Preserve original order
        results = [results_map[mid] for mid in ids]
    else:
        results = [_fetch_one_message(ids[0], fmt)] if ids else []

    print(json.dumps({
        "messages": results,
        "count": len(results),
        "format": fmt,
    }, indent=2))


def cmd_inbox_fetch(args):
    """Search inbox and fetch metadata in one shot (no shell roundtrip)."""
    query = args.query or "in:inbox"
    max_results = args.max_results
    fmt = args.format
    exclude = set(args.exclude.split(",")) if args.exclude else set()

    # Step 1: Search
    params = urllib.parse.urlencode({"q": query, "maxResults": max_results})
    url = f"{GMAIL_BASE}/messages?{params}"

    all_ids = []
    page_token = None

    while True:
        page_url = url + (f"&pageToken={page_token}" if page_token else "")
        resp = api_request("GET", page_url)
        if "error" in resp:
            print(json.dumps(resp, indent=2))
            return

        for m in resp.get("messages", []):
            if m["id"] not in exclude:
                all_ids.append(m["id"])

        page_token = resp.get("nextPageToken")
        if not page_token or len(all_ids) >= max_results:
            break

    all_ids = all_ids[:max_results]

    if not all_ids:
        print(json.dumps({"messages": [], "count": 0, "query": query, "format": fmt}, indent=2))
        return

    # Step 2: Concurrent fetch
    from concurrent.futures import ThreadPoolExecutor, as_completed
    workers = min(len(all_ids), 10)
    results_map = {}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_fetch_one_message, mid, fmt): mid for mid in all_ids}
        for future in as_completed(futures):
            mid = futures[future]
            results_map[mid] = future.result()

    results = [results_map[mid] for mid in all_ids]

    print(json.dumps({
        "messages": results,
        "count": len(results),
        "query": query,
        "format": fmt,
    }, indent=2))


def cmd_modify_labels(args):
    """Add/remove labels from messages (archive = remove INBOX)."""
    ids = [i.strip() for i in args.ids.split(",") if i.strip()]
    add_labels = [l.strip() for l in (args.add or "").split(",") if l.strip()]
    remove_labels = [l.strip() for l in (args.remove or "").split(",") if l.strip()]

    if not add_labels and not remove_labels:
        print(json.dumps({"error": "Must specify --add or --remove labels"}))
        return

    # Use batchModify for efficiency
    body = {
        "ids": ids,
        "addLabelIds": add_labels,
        "removeLabelIds": remove_labels,
    }

    url = f"{GMAIL_BASE}/messages/batchModify"
    resp = api_request("POST", url, body)

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    print(json.dumps({
        "status": "ok",
        "modified": len(ids),
        "addedLabels": add_labels,
        "removedLabels": remove_labels,
    }, indent=2))


def cmd_get_thread(args):
    """Get full thread content."""
    thread_id = args.thread_id
    params = urllib.parse.urlencode({"format": "full"})
    url = f"{GMAIL_BASE}/threads/{thread_id}?{params}"

    resp = api_request("GET", url)
    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    messages = [parse_message_full(m) for m in resp.get("messages", [])]
    print(json.dumps({
        "threadId": thread_id,
        "messages": messages,
        "count": len(messages),
    }, indent=2))


def cmd_get_events(args):
    """Fetch calendar events for a date range."""
    date_str = args.date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    days = args.days

    try:
        start_date = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        print(json.dumps({"error": f"Invalid date format: {date_str}. Use YYYY-MM-DD."}))
        return

    # Use start of day and end of range
    time_min = start_date.isoformat()
    time_max = (start_date + timedelta(days=days)).isoformat()

    params = urllib.parse.urlencode({
        "timeMin": time_min,
        "timeMax": time_max,
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": 100,
    })

    calendar_id = args.calendar_id
    url = f"{CALENDAR_BASE}/calendars/{urllib.parse.quote(calendar_id, safe='')}/events?{params}"

    all_events = []
    page_token = None

    while True:
        page_url = url
        if page_token:
            page_url += f"&pageToken={page_token}"

        resp = api_request("GET", page_url)
        if "error" in resp:
            print(json.dumps(resp, indent=2))
            return

        for event in resp.get("items", []):
            start = event.get("start", {})
            end = event.get("end", {})
            attendees = event.get("attendees", [])

            all_events.append({
                "id": event.get("id", ""),
                "summary": event.get("summary", "(No title)"),
                "start": start.get("dateTime", start.get("date", "")),
                "end": end.get("dateTime", end.get("date", "")),
                "location": event.get("location", ""),
                "hangoutLink": event.get("hangoutLink", ""),
                "conferenceData": _extract_conference_link(event),
                "status": event.get("status", ""),
                "organizer": event.get("organizer", {}).get("email", ""),
                "attendees": [
                    {
                        "email": a.get("email", ""),
                        "displayName": a.get("displayName", ""),
                        "responseStatus": a.get("responseStatus", ""),
                        "self": a.get("self", False),
                    }
                    for a in attendees
                ],
                "description": event.get("description", ""),
            })

        page_token = resp.get("nextPageToken")
        if not page_token:
            break

    print(json.dumps({
        "events": all_events,
        "count": len(all_events),
        "timeMin": time_min,
        "timeMax": time_max,
    }, indent=2))


def _extract_conference_link(event):
    """Extract video conference link from event conference data."""
    conf = event.get("conferenceData", {})
    for ep in conf.get("entryPoints", []):
        if ep.get("entryPointType") == "video":
            return ep.get("uri", "")
    return ""


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="Google Workspace API helper (Gmail + Calendar)")
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # auth
    subparsers.add_parser("auth", help="Refresh access token and verify")

    # search-messages
    p_search = subparsers.add_parser("search-messages", help="Search Gmail messages")
    p_search.add_argument("query", help="Gmail search query (e.g. 'in:inbox')")
    p_search.add_argument("--max-results", type=int, default=MAX_RESULTS_DEFAULT,
                          help="Max messages to return (default 50)")

    # get-messages
    p_get = subparsers.add_parser("get-messages", help="Batch-fetch message metadata or content")
    p_get.add_argument("ids", help="Comma-separated message IDs")
    p_get.add_argument("--format", choices=["metadata", "full"], default="metadata",
                       help="Response format (default: metadata)")

    # inbox-fetch (composite: search + fetch in one shot)
    p_inbox = subparsers.add_parser("inbox-fetch", help="Search inbox and fetch metadata in one shot")
    p_inbox.add_argument("--query", default="in:inbox", help="Gmail search query (default: in:inbox)")
    p_inbox.add_argument("--max-results", type=int, default=MAX_RESULTS_DEFAULT,
                         help="Max messages to return (default 50)")
    p_inbox.add_argument("--format", choices=["metadata", "full"], default="metadata",
                         help="Response format (default: metadata)")
    p_inbox.add_argument("--exclude", default="",
                         help="Comma-separated message IDs to exclude from results")

    # modify-labels
    p_modify = subparsers.add_parser("modify-labels", help="Add/remove labels from messages")
    p_modify.add_argument("ids", help="Comma-separated message IDs")
    p_modify.add_argument("--add", help="Comma-separated label IDs to add")
    p_modify.add_argument("--remove", help="Comma-separated label IDs to remove")

    # get-thread
    p_thread = subparsers.add_parser("get-thread", help="Get full thread content")
    p_thread.add_argument("thread_id", help="Thread ID")

    # get-events
    p_events = subparsers.add_parser("get-events", help="Fetch calendar events")
    p_events.add_argument("--date", help="Start date YYYY-MM-DD (default: today)")
    p_events.add_argument("--days", type=int, default=1, help="Number of days (default: 1)")
    p_events.add_argument("--calendar-id", default="primary",
                          help="Calendar ID (default: primary)")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        sys.exit(1)

    commands = {
        "auth": cmd_auth,
        "search-messages": cmd_search_messages,
        "get-messages": cmd_get_messages,
        "inbox-fetch": cmd_inbox_fetch,
        "modify-labels": cmd_modify_labels,
        "get-thread": cmd_get_thread,
        "get-events": cmd_get_events,
    }

    commands[args.command](args)


if __name__ == "__main__":
    main()
