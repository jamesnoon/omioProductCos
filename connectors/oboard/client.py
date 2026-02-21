#!/usr/bin/env python3
"""
Oboard OKR API Client

REST client for the Oboard OKR system.
Base URL: https://backend.okr-api.com/api/v3/
Auth: API-Token header

Usage:
    python3 client.py objectives [--interval-id ID]
    python3 client.py key-results --objective-id ID
    python3 client.py intervals
    python3 client.py update-kr --kr-id ID --current-value VALUE [--comment TEXT]
    python3 client.py update-objective --objective-id ID --status STATUS
    python3 client.py add-jira --parent-id ID --jira-issue-ids KEY1,KEY2
    python3 client.py create-element --parent-id ID --name NAME [--jira-issue-ids KEY1,KEY2] [--level-id ID] [--interval-id ID] [--contribute]
    python3 client.py get-element --element-id ID
    python3 client.py get-nested --parent-id ID
    python3 client.py check-in --element-id ID --comment "body" [--account-id ID] [--new-value INT] [--new-status INT]
    python3 client.py progress-history --element-id ID
"""

import argparse
import json
import os
import sys
from urllib import request, error, parse


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DEFAULT_BASE_URL = "https://backend.okr-api.com/api/v1"


def get_config():
    """Load config from environment variables or .env file."""

    # Try loading from .env if env vars aren't set
    env_file = os.path.join(os.path.dirname(__file__), "..", "..", ".env")
    if os.path.exists(env_file):
        with open(env_file) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, _, value = line.partition("=")
                    if key.strip() not in os.environ:
                        os.environ[key.strip()] = value.strip()

    token = os.environ.get("OBOARD_API_TOKEN")
    if not token:
        print("Error: OBOARD_API_TOKEN not set. Add it to .env or export it.", file=sys.stderr)
        sys.exit(1)

    base_url = os.environ.get("OBOARD_BASE_URL", DEFAULT_BASE_URL).rstrip("/")
    return token, base_url


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------


def api_request(method, path, token, base_url, data=None, params=None):
    """Make an authenticated request to the Oboard API."""

    url = f"{base_url}/{path.lstrip('/')}"

    if params:
        url += "?" + parse.urlencode(params)

    headers = {
        "API-Token": token,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "OboardClient/1.0",
    }

    body = json.dumps(data).encode("utf-8") if data else None

    req = request.Request(url, data=body, headers=headers, method=method)

    try:
        with request.urlopen(req) as resp:
            response_data = resp.read().decode("utf-8")
            if response_data:
                return json.loads(response_data)
            return None
    except error.HTTPError as e:
        error_body = e.read().decode("utf-8") if e.fp else ""
        print(f"API Error {e.code}: {e.reason}", file=sys.stderr)
        if error_body:
            try:
                print(json.dumps(json.loads(error_body), indent=2), file=sys.stderr)
            except json.JSONDecodeError:
                print(error_body, file=sys.stderr)
        sys.exit(1)
    except error.URLError as e:
        print(f"Connection Error: {e.reason}", file=sys.stderr)
        sys.exit(1)


def base_url_v3(base_url):
    """Convert a v1 base URL to v3 for endpoints that require it."""
    return base_url.replace("/api/v1", "/api/v3")


def get(path, token, base_url, params=None):
    return api_request("GET", path, token, base_url, params=params)


def put(path, token, base_url, data):
    return api_request("PUT", path, token, base_url, data=data)


def post(path, token, base_url, data):
    return api_request("POST", path, token, base_url, data=data)


def patch(path, token, base_url, data):
    return api_request("PATCH", path, token, base_url, data=data)


# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------


def cmd_intervals(token, base_url, args):
    """List available intervals (time periods)."""
    params = {}
    if args.workspace_id:
        params["workspaceId"] = args.workspace_id

    result = get("intervals", token, base_url, params=params)
    print(json.dumps(result, indent=2))


def cmd_objectives(token, base_url, args):
    """List objectives."""
    params = {}
    if args.interval_id:
        params["intervalIds"] = args.interval_id
    if args.workspace_id:
        params["workspaceIds"] = args.workspace_id

    result = get("elements", token, base_url, params=params)

    if result and isinstance(result, list):
        print(f"Found {len(result)} objective(s):\n")
        for obj in result:
            obj_id = obj.get("id", "?")
            name = obj.get("name", obj.get("title", "Untitled"))
            status = obj.get("status", "N/A")
            grade = obj.get("grade", obj.get("progress", "N/A"))
            owner = obj.get("owner", {})
            owner_name = owner.get("displayName", owner.get("name", "Unassigned")) if isinstance(owner, dict) else str(owner)

            print(f"  [{obj_id}] {name}")
            print(f"    Status: {status} | Progress: {grade} | Owner: {owner_name}")

            # Print key results if nested
            krs = obj.get("childElements", obj.get("keyResults", []))
            if krs:
                for kr in krs:
                    kr_id = kr.get("id", "?")
                    kr_name = kr.get("name", kr.get("title", "Untitled"))
                    current = kr.get("currentValue", kr.get("grade", "N/A"))
                    target = kr.get("targetValue", kr.get("target", "N/A"))
                    print(f"      KR [{kr_id}]: {kr_name} ({current}/{target})")
            print()
    else:
        print(json.dumps(result, indent=2))


def cmd_key_results(token, base_url, args):
    """List key results for an objective."""
    if not args.objective_id:
        print("Error: --objective-id is required", file=sys.stderr)
        sys.exit(1)

    params = {"objectiveId": args.objective_id}
    if args.workspace_id:
        params["workspaceId"] = args.workspace_id

    result = get("key-results", token, base_url, params=params)
    print(json.dumps(result, indent=2))


def cmd_update_kr(token, base_url, args):
    """Update a key result's current value."""
    if not args.kr_id:
        print("Error: --kr-id is required", file=sys.stderr)
        sys.exit(1)

    data = {}
    if args.current_value is not None:
        data["currentValue"] = args.current_value
    if args.comment:
        data["comment"] = args.comment
    if args.status:
        data["status"] = args.status

    if not data:
        print("Error: Provide at least one of --current-value, --comment, or --status", file=sys.stderr)
        sys.exit(1)

    result = patch(f"key-results/{args.kr_id}", token, base_url, data=data)
    if result:
        print(json.dumps(result, indent=2))
    else:
        print(f"Key result {args.kr_id} updated successfully.")


def cmd_update_objective(token, base_url, args):
    """Update an objective's status."""
    if not args.objective_id:
        print("Error: --objective-id is required", file=sys.stderr)
        sys.exit(1)

    data = {}
    if args.status:
        data["status"] = args.status
    if args.comment:
        data["comment"] = args.comment

    if not data:
        print("Error: Provide at least one of --status or --comment", file=sys.stderr)
        sys.exit(1)

    result = patch(f"objectives/{args.objective_id}", token, base_url, data=data)
    if result:
        print(json.dumps(result, indent=2))
    else:
        print(f"Objective {args.objective_id} updated successfully.")


def cmd_add_jira(token, base_url, args):
    """Add a Jira issue as a child element under a parent (Objective, KR, etc.).

    Uses the v3 API endpoint: POST /api/v3/elements

    This creates a child element of type "Jira issue" (typeId=5, levelId=7859)
    under the specified parent. The Jira issue's summary, type, and status are
    auto-resolved from Jira by the Oboard API.

    Key details discovered through API exploration (2026-02-18):
    - Linked Jiras are child elements, not a property of the parent
    - They use levelId=7859 ("Jira issue" level) and fieldTypeId=5
    - Values (originalValue, currentValue, targetValue) should be null
    - The name convention is "{JIRA-KEY} {summary}" matching existing elements
    - contribute=true by default so Jira progress feeds into parent grade
    """
    # Look up parent to inherit workspace/interval
    parent = get(f"elements/{args.parent_id}", token, base_url)
    if not parent:
        print(f"Error: Could not fetch parent element {args.parent_id}", file=sys.stderr)
        sys.exit(1)

    workspace_id = int(args.workspace_id) if args.workspace_id else parent.get("workspaceId")
    interval_id = int(args.interval_id) if args.interval_id else parent.get("intervalId")

    # Resolve Jira issue name if not provided
    jira_keys = [k.strip() for k in args.jira_issue_ids.split(",")]
    name = args.name if args.name else ", ".join(jira_keys)

    data = {
        "workspaceId": workspace_id,
        "intervalId": interval_id,
        "levelId": 7859,  # "Jira issue" level
        "name": name,
        "parentId": int(args.parent_id),
        "jiraIssueIds": jira_keys,
        "fieldTypeId": 5,  # Jira issue field type
        "users": [],
        "groups": [],
        "originalValue": None,
        "currentValue": None,
        "targetValue": None,
        "gradeMode": 1,
        "confidenceLevelId": None,
        "contribute": True,
        "description": None,
        "dueDate": None,
        "dueDateManual": None,
        "elementStartDate": None,
        "startDateManual": None,
        "labelIds": [],
        "customFields": {},
    }

    result = post("elements", token, base_url_v3(base_url), data=data)
    if result:
        elements = result.get("elements", [])
        if elements:
            el = elements[0]
            print(f"Created Jira issue element {el.get('displayId')} (ID: {el.get('id')})")
            print(f"  Jira: {el.get('jiraIssueId')} ({el.get('issueType')}, {el.get('jiraStatus')})")
            print(f"  Parent: {parent.get('displayId')} — {parent.get('name')}")
            print(f"  Level: {el.get('levelName')}")
            print(f"  Contribute: {el.get('contribute')}")
            print(f"\nFull response:")
        print(json.dumps(result, indent=2))
    else:
        print("Element created (no response body).")


def cmd_create_element(token, base_url, args):
    """Create a new generic element (Objective, KR, etc.) under a parent.

    Uses the v3 API endpoint: POST /api/v3/elements

    Required fields: workspaceId, intervalId, levelId, name.
    The API also requires users, groups even when empty.

    For adding Jira issues to elements, use the add-jira command instead.
    """
    if not args.parent_id:
        print("Error: --parent-id is required", file=sys.stderr)
        sys.exit(1)

    # Look up parent to inherit workspace/interval if not provided
    parent = get(f"elements/{args.parent_id}", token, base_url)
    if not parent:
        print(f"Error: Could not fetch parent element {args.parent_id}", file=sys.stderr)
        sys.exit(1)

    workspace_id = int(args.workspace_id) if args.workspace_id else parent.get("workspaceId")
    interval_id = int(args.interval_id) if args.interval_id else parent.get("intervalId")
    level_id = int(args.level_id) if args.level_id else parent.get("levelId")

    data = {
        "workspaceId": workspace_id,
        "intervalId": interval_id,
        "levelId": level_id,
        "name": args.name,
        "parentId": int(args.parent_id),
        "users": [],
        "groups": [],
        "originalValue": 0,
        "currentValue": 0,
        "targetValue": 100,
        "gradeMode": 1,
        "confidenceLevelId": None,
        "contribute": args.contribute or False,
        "description": args.description or None,
        "dueDate": None,
        "dueDateManual": None,
        "elementStartDate": None,
        "startDateManual": None,
        "labelIds": [],
        "customFields": {},
    }

    # Link Jira issues if provided
    if args.jira_issue_ids:
        jira_keys = [k.strip() for k in args.jira_issue_ids.split(",")]
        data["jiraIssueIds"] = jira_keys
        data["fieldTypeId"] = 5  # Jira issue type

    result = post("elements", token, base_url_v3(base_url), data=data)
    if result:
        elements = result.get("elements", [])
        if elements:
            el = elements[0]
            print(f"Created element {el.get('displayId')} (ID: {el.get('id')})")
            print(f"  Name: {el.get('name')}")
            print(f"  Parent: {args.parent_id}")
            if el.get("jiraIssueId"):
                print(f"  Jira: {el.get('jiraIssueId')} (status: {el.get('jiraStatus')})")
            print(f"\nFull response:")
        print(json.dumps(result, indent=2))
    else:
        print("Element created (no response body).")


def cmd_get_element(token, base_url, args):
    """Fetch a single element by ID."""
    result = get(f"elements/{args.element_id}", token, base_url)
    print(json.dumps(result, indent=2))


def cmd_get_nested(token, base_url, args):
    """Fetch children of a parent element."""
    result = get("elements/nested", token, base_url_v3(base_url),
                 params={"parentId": args.parent_id})
    print(json.dumps(result, indent=2))


def cmd_check_in(token, base_url, args):
    """Submit a check-in for an OKR element via POST /api/v1/checkin.

    Posts a check-in with a rendered comment body, date, and optionally
    newValue/newStatus (only for elements without Jira-driven progress).

    Account ID discovery: if --account-id is not provided, fetches the
    element to extract the owner's account ID from the users array.

    See connectors/oboard/check-in-api.md for full API spec.
    """
    if not args.element_id:
        print("Error: --element-id is required", file=sys.stderr)
        sys.exit(1)
    if not args.comment:
        print("Error: --comment is required (rendered check-in body)", file=sys.stderr)
        sys.exit(1)

    # Discover account ID if not provided
    account_id = args.account_id
    if not account_id:
        element = get(f"elements/{args.element_id}", token, base_url)
        if not element:
            print(f"Error: Could not fetch element {args.element_id} to discover account ID",
                  file=sys.stderr)
            sys.exit(1)
        users = element.get("users", [])
        if users:
            # Try accountId first, fall back to id
            account_id = users[0].get("accountId") or users[0].get("id")
        if not account_id:
            print("Error: Could not discover accountId from element owner. "
                  "Provide --account-id explicitly.", file=sys.stderr)
            sys.exit(1)
        print(f"Discovered accountId: {account_id}", file=sys.stderr)

    # Build checkin date (today at midnight UTC if not provided)
    if args.checkin_date:
        checkin_date = args.checkin_date
    else:
        from datetime import datetime, timezone
        checkin_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT00:00:00.000Z")

    data = {
        "elementId": int(args.element_id),
        "checkinDate": checkin_date,
        "accountId": str(account_id),
        "comment": args.comment,
    }

    # Optional: newValue and newStatus (only for non-Jira-driven elements)
    if args.new_value is not None:
        data["newValue"] = args.new_value
    if args.new_status is not None:
        data["newStatus"] = args.new_status

    result = post("checkin", token, base_url, data=data)
    if result:
        print(json.dumps(result, indent=2))
    else:
        print(f"Check-in submitted for element {args.element_id}.")


def cmd_progress_history(token, base_url, args):
    """Fetch progress history for an element (stub — endpoint TBD)."""
    print("Error: progress-history not yet implemented. API endpoint TBD.",
          file=sys.stderr)
    sys.exit(1)


def cmd_discover(token, base_url, args):
    """Discover available API endpoints by probing common paths."""
    paths_to_try = [
        "intervals",
        "elements",
        "objectives",
        "key-results",
        "workspaces",
        "users",
        "me",
        "user/me",
        "current-user",
    ]

    print(f"Probing API at {base_url}...\n")
    for path in paths_to_try:
        url = f"{base_url}/{path}"
        headers = {
            "API-Token": token,
            "Accept": "application/json",
        }
        req = request.Request(url, headers=headers, method="GET")
        try:
            with request.urlopen(req) as resp:
                data = resp.read().decode("utf-8")
                try:
                    parsed = json.loads(data)
                    if isinstance(parsed, list):
                        print(f"  ✅ GET /{path} — {resp.status} (array, {len(parsed)} items)")
                    elif isinstance(parsed, dict):
                        keys = list(parsed.keys())[:5]
                        print(f"  ✅ GET /{path} — {resp.status} (object, keys: {keys})")
                    else:
                        print(f"  ✅ GET /{path} — {resp.status}")
                except json.JSONDecodeError:
                    print(f"  ✅ GET /{path} — {resp.status} (non-JSON response)")
        except error.HTTPError as e:
            print(f"  ❌ GET /{path} — {e.code} {e.reason}")
        except error.URLError as e:
            print(f"  ❌ GET /{path} — Connection error: {e.reason}")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main():
    parser = argparse.ArgumentParser(
        description="Oboard OKR API Client",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # Shared args
    shared = argparse.ArgumentParser(add_help=False)
    shared.add_argument("--workspace-id", help="Workspace ID")

    # intervals
    subparsers.add_parser("intervals", parents=[shared], help="List time intervals")

    # objectives
    obj_parser = subparsers.add_parser("objectives", parents=[shared], help="List objectives")
    obj_parser.add_argument("--interval-id", help="Filter by interval/time period ID")

    # key-results
    kr_parser = subparsers.add_parser("key-results", parents=[shared], help="List key results")
    kr_parser.add_argument("--objective-id", required=True, help="Objective ID")

    # update-kr
    ukr_parser = subparsers.add_parser("update-kr", parents=[shared], help="Update a key result")
    ukr_parser.add_argument("--kr-id", required=True, help="Key result ID")
    ukr_parser.add_argument("--current-value", type=float, help="New current value")
    ukr_parser.add_argument("--status", help="New status")
    ukr_parser.add_argument("--comment", help="Status comment")

    # update-objective
    uo_parser = subparsers.add_parser("update-objective", parents=[shared], help="Update an objective")
    uo_parser.add_argument("--objective-id", required=True, help="Objective ID")
    uo_parser.add_argument("--status", help="New status")
    uo_parser.add_argument("--comment", help="Status comment")

    # add-jira
    aj_parser = subparsers.add_parser("add-jira", parents=[shared], help="Add Jira issue(s) as child elements under a parent")
    aj_parser.add_argument("--parent-id", required=True, help="Parent element ID (Objective or KR)")
    aj_parser.add_argument("--jira-issue-ids", required=True, help="Comma-separated Jira issue keys (e.g. UKI-4819,UKI-4820)")
    aj_parser.add_argument("--name", help="Element name (defaults to Jira key)")
    aj_parser.add_argument("--interval-id", help="Interval ID (defaults to parent's interval)")

    # create-element
    ce_parser = subparsers.add_parser("create-element", parents=[shared], help="Create a generic element under a parent")
    ce_parser.add_argument("--parent-id", required=True, help="Parent element ID")
    ce_parser.add_argument("--name", required=True, help="Element name")
    ce_parser.add_argument("--jira-issue-ids", help="Comma-separated Jira issue keys (e.g. UKI-4819,UKI-4820)")
    ce_parser.add_argument("--level-id", help="Level ID (defaults to parent's level)")
    ce_parser.add_argument("--interval-id", help="Interval ID (defaults to parent's interval)")
    ce_parser.add_argument("--contribute", action="store_true", help="Contribute grade to parent")
    ce_parser.add_argument("--description", help="Element description")

    # get-element
    ge_parser = subparsers.add_parser("get-element", parents=[shared], help="Fetch a single element by ID")
    ge_parser.add_argument("--element-id", required=True, help="Element ID to fetch")

    # get-nested
    gn_parser = subparsers.add_parser("get-nested", parents=[shared], help="Fetch children of a parent element")
    gn_parser.add_argument("--parent-id", required=True, help="Parent element ID")

    # check-in
    ci_parser = subparsers.add_parser("check-in", parents=[shared], help="Submit a check-in for an OKR element")
    ci_parser.add_argument("--element-id", required=True, help="Element ID to check in")
    ci_parser.add_argument("--comment", required=True, help="Rendered check-in body (the populated template)")
    ci_parser.add_argument("--account-id", help="User account ID (auto-discovered from element owner if omitted)")
    ci_parser.add_argument("--checkin-date", help="Check-in date in ISO format (default: today)")
    ci_parser.add_argument("--new-value", type=int, help="New progress value (integer, only for non-Jira-driven elements)")
    ci_parser.add_argument("--new-status", type=int, help="New status value (integer, only for non-Jira-driven elements)")

    # progress-history
    ph_parser = subparsers.add_parser("progress-history", parents=[shared], help="Fetch progress history (stub)")
    ph_parser.add_argument("--element-id", required=True, help="Element ID")

    # discover
    subparsers.add_parser("discover", help="Discover available API endpoints")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        sys.exit(1)

    token, base_url = get_config()

    commands = {
        "intervals": cmd_intervals,
        "objectives": cmd_objectives,
        "key-results": cmd_key_results,
        "update-kr": cmd_update_kr,
        "update-objective": cmd_update_objective,
        "add-jira": cmd_add_jira,
        "create-element": cmd_create_element,
        "get-element": cmd_get_element,
        "get-nested": cmd_get_nested,
        "check-in": cmd_check_in,
        "progress-history": cmd_progress_history,
        "discover": cmd_discover,
    }

    commands[args.command](token, base_url, args)


if __name__ == "__main__":
    main()
