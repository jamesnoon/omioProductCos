#!/usr/bin/env python3
"""
Notion API helper for PTL and Stakeholder skills.

Subcommands:
  discover              Search for all databases shared with the integration
  schema <db_id>        Get database schema (properties and types)
  pull <db_id>          Fetch all pages (optionally --since ISO_DATE)
  create <db_id>        Create a new page (--props JSON)
  update <page_id>      Update a page (--props JSON)
  query <db_id>         Query with filters (--filter JSON --sorts JSON)
  add-properties <db_id>  Add new properties to a database schema (--props JSON)
  get-blocks <page_id>  Get page body content (child blocks)
  append-blocks <page_id> Append blocks to a page body (--blocks JSON)
  upload-file <path>    Upload a file to Notion (returns file_upload_id)

Reads OMIO_NOTION_TOKEN from .env in the project root.
Outputs JSON to stdout.
"""

import argparse
import json
import mimetypes
import os
import sys
import time
import urllib.request
import urllib.error
import urllib.parse
from pathlib import Path

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

NOTION_VERSION = "2022-06-28"
BASE_URL = "https://api.notion.com/v1"
RATE_LIMIT_DELAY = 0.35  # seconds between requests (Notion: 3 req/s)
MAX_PAGE_SIZE = 100


def load_token():
    """Load OMIO_NOTION_TOKEN from .env file."""
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if env_path.exists():
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if line.startswith("OMIO_NOTION_TOKEN="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    token = os.environ.get("OMIO_NOTION_TOKEN")
    if token:
        return token
    print(json.dumps({"error": "OMIO_NOTION_TOKEN not found in .env or environment"}))
    sys.exit(1)


TOKEN = None  # lazy-loaded


def get_token():
    global TOKEN
    if TOKEN is None:
        TOKEN = load_token()
    return TOKEN


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------

def notion_request(method, path, body=None, retries=3):
    """Make a request to the Notion API."""
    url = f"{BASE_URL}{path}"
    headers = {
        "Authorization": f"Bearer {get_token()}",
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
    }

    data = json.dumps(body).encode("utf-8") if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)

    for attempt in range(retries):
        try:
            time.sleep(RATE_LIMIT_DELAY)
            with urllib.request.urlopen(req) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            error_body = e.read().decode("utf-8") if e.fp else ""
            if e.code == 429 and attempt < retries - 1:
                retry_after = float(e.headers.get("Retry-After", 1))
                time.sleep(retry_after)
                continue
            return {"error": f"HTTP {e.code}", "message": error_body}
        except urllib.error.URLError as e:
            if attempt < retries - 1:
                time.sleep(1)
                continue
            return {"error": "Connection failed", "message": str(e.reason)}

    return {"error": "Max retries exceeded"}


def notion_multipart_upload(path, file_path, content_type, retries=3):
    """Send a file to Notion using multipart/form-data."""
    url = f"{BASE_URL}{path}"
    boundary = f"----NotionUpload{int(time.time() * 1000)}"

    with open(file_path, "rb") as f:
        file_data = f.read()

    filename = os.path.basename(file_path)
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n"
        f"\r\n"
    ).encode("utf-8") + file_data + f"\r\n--{boundary}--\r\n".encode("utf-8")

    headers = {
        "Authorization": f"Bearer {get_token()}",
        "Notion-Version": NOTION_VERSION,
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    }

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")

    for attempt in range(retries):
        try:
            time.sleep(RATE_LIMIT_DELAY)
            with urllib.request.urlopen(req) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            error_body = e.read().decode("utf-8") if e.fp else ""
            if e.code == 429 and attempt < retries - 1:
                retry_after = float(e.headers.get("Retry-After", 1))
                time.sleep(retry_after)
                continue
            return {"error": f"HTTP {e.code}", "message": error_body}
        except urllib.error.URLError as e:
            if attempt < retries - 1:
                time.sleep(1)
                continue
            return {"error": "Connection failed", "message": str(e.reason)}

    return {"error": "Max retries exceeded"}


def paginated_query(path, body=None):
    """Query with automatic pagination. Returns all results."""
    all_results = []
    has_more = True
    start_cursor = None

    while has_more:
        payload = dict(body or {})
        payload["page_size"] = MAX_PAGE_SIZE
        if start_cursor:
            payload["start_cursor"] = start_cursor

        resp = notion_request("POST", path, payload)

        if "error" in resp:
            return resp

        all_results.extend(resp.get("results", []))
        has_more = resp.get("has_more", False)
        start_cursor = resp.get("next_cursor")

    return {"results": all_results, "count": len(all_results)}


# ---------------------------------------------------------------------------
# Property serialisation helpers
# ---------------------------------------------------------------------------

def serialize_property(prop_type, value):
    """Convert a simple value into Notion property format for writing."""
    if value is None:
        return None

    if prop_type == "title":
        return {"title": [{"text": {"content": str(value)}}]}
    elif prop_type == "rich_text":
        return {"rich_text": [{"text": {"content": str(value)}}]}
    elif prop_type == "number":
        return {"number": float(value) if value else None}
    elif prop_type == "select":
        return {"select": {"name": str(value)}}
    elif prop_type == "multi_select":
        if isinstance(value, list):
            return {"multi_select": [{"name": str(v)} for v in value]}
        return {"multi_select": [{"name": str(value)}]}
    elif prop_type == "date":
        if isinstance(value, dict):
            return {"date": value}
        return {"date": {"start": str(value)}}
    elif prop_type == "checkbox":
        return {"checkbox": bool(value)}
    elif prop_type == "url":
        return {"url": str(value) if value else None}
    elif prop_type == "email":
        return {"email": str(value) if value else None}
    elif prop_type == "phone_number":
        return {"phone_number": str(value) if value else None}
    elif prop_type == "status":
        return {"status": {"name": str(value)}}
    elif prop_type == "relation":
        if isinstance(value, list):
            return {"relation": [{"id": str(v)} for v in value]}
        return {"relation": [{"id": str(value)}]}
    elif prop_type == "files":
        if not isinstance(value, list):
            value = [value]
        file_objects = []
        for v in value:
            v = str(v)
            if v.startswith("upload:"):
                file_objects.append({
                    "type": "file_upload",
                    "file_upload": {"id": v[7:]},
                    "name": v[7:],
                })
            elif v.startswith("http://") or v.startswith("https://"):
                file_objects.append({
                    "type": "external",
                    "external": {"url": v},
                    "name": v.rsplit("/", 1)[-1] or v,
                })
            else:
                file_objects.append({
                    "type": "external",
                    "external": {"url": v},
                    "name": v,
                })
        return {"files": file_objects}
    else:
        # For unsupported types, return as-is (caller may have pre-formatted)
        return value


def deserialize_property(prop):
    """Extract a simple value from a Notion property object."""
    prop_type = prop.get("type")

    if prop_type == "title":
        parts = prop.get("title", [])
        return "".join(p.get("plain_text", "") for p in parts)
    elif prop_type == "rich_text":
        parts = prop.get("rich_text", [])
        return "".join(p.get("plain_text", "") for p in parts)
    elif prop_type == "number":
        return prop.get("number")
    elif prop_type == "select":
        sel = prop.get("select")
        return sel.get("name") if sel else None
    elif prop_type == "multi_select":
        return [s.get("name") for s in prop.get("multi_select", [])]
    elif prop_type == "date":
        d = prop.get("date")
        if d:
            return {"start": d.get("start"), "end": d.get("end")}
        return None
    elif prop_type == "checkbox":
        return prop.get("checkbox")
    elif prop_type == "url":
        return prop.get("url")
    elif prop_type == "email":
        return prop.get("email")
    elif prop_type == "phone_number":
        return prop.get("phone_number")
    elif prop_type == "status":
        s = prop.get("status")
        return s.get("name") if s else None
    elif prop_type == "people":
        return [p.get("name", p.get("id", "")) for p in prop.get("people", [])]
    elif prop_type == "relation":
        return [r.get("id") for r in prop.get("relation", [])]
    elif prop_type == "formula":
        f = prop.get("formula", {})
        f_type = f.get("type")
        return f.get(f_type) if f_type else None
    elif prop_type == "rollup":
        r = prop.get("rollup", {})
        r_type = r.get("type")
        return r.get(r_type) if r_type else None
    elif prop_type == "created_time":
        return prop.get("created_time")
    elif prop_type == "last_edited_time":
        return prop.get("last_edited_time")
    elif prop_type == "created_by":
        cb = prop.get("created_by", {})
        return cb.get("name", cb.get("id", ""))
    elif prop_type == "last_edited_by":
        eb = prop.get("last_edited_by", {})
        return eb.get("name", eb.get("id", ""))
    elif prop_type == "files":
        return [f.get("name", f.get("external", {}).get("url", "")) for f in prop.get("files", [])]
    elif prop_type == "unique_id":
        uid = prop.get("unique_id", {})
        prefix = uid.get("prefix", "")
        number = uid.get("number", "")
        return f"{prefix}-{number}" if prefix else str(number)
    else:
        return f"[unsupported: {prop_type}]"


def deserialize_page(page):
    """Convert a Notion page into a simplified dict."""
    result = {
        "id": page["id"],
        "url": page.get("url", ""),
        "created_time": page.get("created_time", ""),
        "last_edited_time": page.get("last_edited_time", ""),
        "archived": page.get("archived", False),
        "properties": {},
    }

    for name, prop in page.get("properties", {}).items():
        result["properties"][name] = {
            "type": prop.get("type"),
            "value": deserialize_property(prop),
        }

    return result


# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

def cmd_discover(args):
    """Search for all databases shared with the integration."""
    resp = paginated_query("/search", {"filter": {"property": "object", "value": "database"}})

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    databases = []
    for db in resp["results"]:
        title_parts = db.get("title", [])
        title = "".join(p.get("plain_text", "") for p in title_parts)
        databases.append({
            "id": db["id"],
            "title": title,
            "url": db.get("url", ""),
            "created_time": db.get("created_time", ""),
            "last_edited_time": db.get("last_edited_time", ""),
            "property_count": len(db.get("properties", {})),
        })

    print(json.dumps({"databases": databases, "count": len(databases)}, indent=2))


def cmd_schema(args):
    """Get database schema."""
    resp = notion_request("GET", f"/databases/{args.db_id}")

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    title_parts = resp.get("title", [])
    title = "".join(p.get("plain_text", "") for p in title_parts)

    schema = {}
    for name, prop in resp.get("properties", {}).items():
        prop_info = {"type": prop["type"]}

        if prop["type"] == "select":
            prop_info["options"] = [o["name"] for o in prop.get("select", {}).get("options", [])]
        elif prop["type"] == "multi_select":
            prop_info["options"] = [o["name"] for o in prop.get("multi_select", {}).get("options", [])]
        elif prop["type"] == "status":
            groups = prop.get("status", {}).get("groups", [])
            prop_info["options"] = [o["name"] for o in prop.get("status", {}).get("options", [])]
            prop_info["groups"] = [{"name": g["name"], "option_ids": g.get("option_ids", [])} for g in groups]
        elif prop["type"] == "relation":
            prop_info["database_id"] = prop.get("relation", {}).get("database_id")
        elif prop["type"] == "formula":
            prop_info["expression"] = prop.get("formula", {}).get("expression")
        elif prop["type"] == "rollup":
            prop_info["relation_property_name"] = prop.get("rollup", {}).get("relation_property_name")
            prop_info["rollup_property_name"] = prop.get("rollup", {}).get("rollup_property_name")
            prop_info["function"] = prop.get("rollup", {}).get("function")
        elif prop["type"] == "unique_id":
            prop_info["prefix"] = prop.get("unique_id", {}).get("prefix")

        schema[name] = prop_info

    print(json.dumps({"id": resp["id"], "title": title, "schema": schema}, indent=2))


def cmd_pull(args):
    """Fetch all pages from a database."""
    body = {}

    if args.since:
        body["filter"] = {
            "timestamp": "last_edited_time",
            "last_edited_time": {"after": args.since}
        }

    if args.sorts:
        body["sorts"] = json.loads(args.sorts)

    resp = paginated_query(f"/databases/{args.db_id}/query", body)

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    pages = [deserialize_page(p) for p in resp["results"]]
    print(json.dumps({"pages": pages, "count": len(pages)}, indent=2))


def cmd_create(args):
    """Create a new page in a database."""
    props_input = json.loads(args.props)
    schema = None

    # Fetch schema to know property types
    schema_resp = notion_request("GET", f"/databases/{args.db_id}")
    if "error" in schema_resp:
        print(json.dumps(schema_resp, indent=2))
        return
    schema = schema_resp.get("properties", {})

    # Build Notion-formatted properties
    notion_props = {}
    for name, value in props_input.items():
        if name in schema:
            prop_type = schema[name]["type"]
            serialized = serialize_property(prop_type, value)
            if serialized is not None:
                notion_props[name] = serialized
        else:
            print(json.dumps({"error": f"Unknown property: {name}", "available": list(schema.keys())}))
            return

    body = {
        "parent": {"database_id": args.db_id},
        "properties": notion_props,
    }

    resp = notion_request("POST", "/pages", body)

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    print(json.dumps(deserialize_page(resp), indent=2))


def cmd_update(args):
    """Update a page's properties."""
    props_input = json.loads(args.props)

    # Fetch the page to get its parent database and current properties
    page_resp = notion_request("GET", f"/pages/{args.page_id}")
    if "error" in page_resp:
        print(json.dumps(page_resp, indent=2))
        return

    # Get the database schema for property types
    parent = page_resp.get("parent", {})
    db_id = parent.get("database_id")
    if db_id:
        schema_resp = notion_request("GET", f"/databases/{db_id}")
        if "error" not in schema_resp:
            schema = schema_resp.get("properties", {})
        else:
            schema = {}
    else:
        schema = {}

    # Build Notion-formatted properties
    notion_props = {}
    for name, value in props_input.items():
        if name in schema:
            prop_type = schema[name]["type"]
            serialized = serialize_property(prop_type, value)
            if serialized is not None:
                notion_props[name] = serialized
        else:
            # Try to infer from the page's current properties
            current_props = page_resp.get("properties", {})
            if name in current_props:
                prop_type = current_props[name].get("type")
                serialized = serialize_property(prop_type, value)
                if serialized is not None:
                    notion_props[name] = serialized
            else:
                print(json.dumps({"error": f"Unknown property: {name}"}))
                return

    resp = notion_request("PATCH", f"/pages/{args.page_id}", {"properties": notion_props})

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    print(json.dumps(deserialize_page(resp), indent=2))


def cmd_query(args):
    """Query a database with filters and sorts."""
    body = {}

    if args.filter:
        body["filter"] = json.loads(args.filter)
    if args.sorts:
        body["sorts"] = json.loads(args.sorts)

    resp = paginated_query(f"/databases/{args.db_id}/query", body)

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    pages = [deserialize_page(p) for p in resp["results"]]
    print(json.dumps({"pages": pages, "count": len(pages)}, indent=2))


def cmd_add_properties(args):
    """Add new properties to a database schema."""
    props_input = json.loads(args.props)

    # Build Notion-formatted property definitions
    notion_props = {}
    for name, definition in props_input.items():
        prop_type = definition.get("type") if isinstance(definition, dict) else definition
        prop_def = {}

        if prop_type == "rich_text":
            prop_def = {"rich_text": {}}
        elif prop_type == "number":
            prop_def = {"number": {"format": definition.get("format", "number") if isinstance(definition, dict) else "number"}}
        elif prop_type == "select":
            options = definition.get("options", []) if isinstance(definition, dict) else []
            prop_def = {"select": {"options": [{"name": o} for o in options]}}
        elif prop_type == "multi_select":
            options = definition.get("options", []) if isinstance(definition, dict) else []
            prop_def = {"multi_select": {"options": [{"name": o} for o in options]}}
        elif prop_type == "date":
            prop_def = {"date": {}}
        elif prop_type == "checkbox":
            prop_def = {"checkbox": {}}
        elif prop_type == "url":
            prop_def = {"url": {}}
        elif prop_type == "email":
            prop_def = {"email": {}}
        elif prop_type == "phone_number":
            prop_def = {"phone_number": {}}
        elif prop_type == "people":
            prop_def = {"people": {}}
        elif prop_type == "relation":
            db_id = definition.get("database_id") if isinstance(definition, dict) else None
            if db_id:
                prop_def = {"relation": {"database_id": db_id, "single_property": {}}}
            else:
                print(json.dumps({"error": f"Relation property '{name}' requires database_id"}))
                return
        elif prop_type == "status":
            options = definition.get("options", []) if isinstance(definition, dict) else []
            groups = definition.get("groups", []) if isinstance(definition, dict) else []
            status_def = {}
            if options:
                status_def["options"] = [{"name": o} for o in options]
            if groups:
                status_def["groups"] = groups
            prop_def = {"status": status_def}
        else:
            print(json.dumps({"error": f"Unsupported property type: {prop_type}"}))
            return

        notion_props[name] = prop_def

    resp = notion_request("PATCH", f"/databases/{args.db_id}", {"properties": notion_props})

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    # Return the updated schema
    schema = {}
    for name, prop in resp.get("properties", {}).items():
        prop_info = {"type": prop["type"]}
        if prop["type"] == "select":
            prop_info["options"] = [o["name"] for o in prop.get("select", {}).get("options", [])]
        elif prop["type"] == "multi_select":
            prop_info["options"] = [o["name"] for o in prop.get("multi_select", {}).get("options", [])]
        elif prop["type"] == "status":
            prop_info["options"] = [o["name"] for o in prop.get("status", {}).get("options", [])]
        schema[name] = prop_info

    title_parts = resp.get("title", [])
    title = "".join(p.get("plain_text", "") for p in title_parts)
    print(json.dumps({"id": resp["id"], "title": title, "schema": schema, "properties_added": list(notion_props.keys())}, indent=2))


def deserialize_block(block):
    """Convert a Notion block into a simplified dict."""
    block_type = block.get("type", "")
    result = {
        "id": block["id"],
        "type": block_type,
        "created_time": block.get("created_time", ""),
        "last_edited_time": block.get("last_edited_time", ""),
        "has_children": block.get("has_children", False),
    }

    # Extract text content from common block types
    type_data = block.get(block_type, {})
    if block_type in ("paragraph", "heading_1", "heading_2", "heading_3",
                       "bulleted_list_item", "numbered_list_item", "quote",
                       "callout", "toggle"):
        rich_text = type_data.get("rich_text", [])
        result["text"] = "".join(rt.get("plain_text", "") for rt in rich_text)
    elif block_type == "divider":
        result["text"] = "---"
    elif block_type == "to_do":
        rich_text = type_data.get("rich_text", [])
        result["text"] = "".join(rt.get("plain_text", "") for rt in rich_text)
        result["checked"] = type_data.get("checked", False)
    elif block_type in ("image", "file", "pdf", "video", "audio"):
        source_type = type_data.get("type", "")
        if source_type == "external":
            result["url"] = type_data.get("external", {}).get("url", "")
        elif source_type == "file":
            result["url"] = type_data.get("file", {}).get("url", "")
            result["expiry_time"] = type_data.get("file", {}).get("expiry_time", "")
        elif source_type == "file_upload":
            result["file_upload_id"] = type_data.get("file_upload", {}).get("id", "")
        caption = type_data.get("caption", [])
        if caption:
            result["caption"] = "".join(rt.get("plain_text", "") for rt in caption)

    return result


def cmd_get_blocks(args):
    """Get page body content (child blocks)."""
    all_blocks = []
    has_more = True
    start_cursor = None

    while has_more:
        path = f"/blocks/{args.page_id}/children?page_size={MAX_PAGE_SIZE}"
        if start_cursor:
            path += f"&start_cursor={start_cursor}"

        resp = notion_request("GET", path)

        if "error" in resp:
            print(json.dumps(resp, indent=2))
            return

        for block in resp.get("results", []):
            all_blocks.append(deserialize_block(block))

        has_more = resp.get("has_more", False)
        start_cursor = resp.get("next_cursor")

    print(json.dumps({"blocks": all_blocks, "count": len(all_blocks)}, indent=2))


def build_rich_text(text):
    """Helper to build a rich_text array from a string."""
    if not text:
        return []
    return [{"type": "text", "text": {"content": str(text)}}]


def cmd_append_blocks(args):
    """Append blocks to a page body."""
    blocks_input = json.loads(args.blocks)

    # Convert simplified block format to Notion API format
    notion_blocks = []
    for block in blocks_input:
        block_type = block.get("type", "paragraph")
        text = block.get("text", "")

        if block_type in ("paragraph", "heading_1", "heading_2", "heading_3",
                           "bulleted_list_item", "numbered_list_item", "quote"):
            notion_blocks.append({
                "object": "block",
                "type": block_type,
                block_type: {"rich_text": build_rich_text(text)}
            })
        elif block_type == "divider":
            notion_blocks.append({
                "object": "block",
                "type": "divider",
                "divider": {}
            })
        elif block_type == "callout":
            icon = block.get("icon", "📝")
            notion_blocks.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": build_rich_text(text),
                    "icon": {"type": "emoji", "emoji": icon}
                }
            })
        elif block_type == "toggle":
            children = block.get("children", [])
            notion_children = []
            for child in children:
                child_type = child.get("type", "paragraph")
                notion_children.append({
                    "object": "block",
                    "type": child_type,
                    child_type: {"rich_text": build_rich_text(child.get("text", ""))}
                })
            notion_blocks.append({
                "object": "block",
                "type": "toggle",
                "toggle": {
                    "rich_text": build_rich_text(text),
                    "children": notion_children
                }
            })
        elif block_type == "to_do":
            notion_blocks.append({
                "object": "block",
                "type": "to_do",
                "to_do": {
                    "rich_text": build_rich_text(text),
                    "checked": block.get("checked", False)
                }
            })
        elif block_type in ("image", "file", "pdf", "video", "audio"):
            media_content = {}
            if "file_upload_id" in block:
                media_content["type"] = "file_upload"
                media_content["file_upload"] = {"id": block["file_upload_id"]}
            elif "url" in block:
                media_content["type"] = "external"
                media_content["external"] = {"url": block["url"]}
            caption = block.get("caption")
            if caption:
                media_content["caption"] = build_rich_text(caption)
            notion_blocks.append({
                "object": "block",
                "type": block_type,
                block_type: media_content
            })

    resp = notion_request("PATCH", f"/blocks/{args.page_id}/children", {"children": notion_blocks})

    if "error" in resp:
        print(json.dumps(resp, indent=2))
        return

    appended = [deserialize_block(b) for b in resp.get("results", [])]
    print(json.dumps({"appended": appended, "count": len(appended)}, indent=2))


def cmd_upload_file(args):
    """Upload a file to Notion (two-step: create + send)."""
    file_path = args.path
    if not os.path.isfile(file_path):
        print(json.dumps({"error": f"File not found: {file_path}"}))
        sys.exit(1)

    file_size = os.path.getsize(file_path)
    max_size = 20 * 1024 * 1024  # 20 MB single-part limit
    if file_size > max_size:
        print(json.dumps({"error": f"File too large: {file_size} bytes (max {max_size})"}))
        sys.exit(1)

    content_type = mimetypes.guess_type(file_path)[0] or "application/octet-stream"
    filename = os.path.basename(file_path)

    # Step 1: Create the file upload object
    create_resp = notion_request("POST", "/file_uploads", {
        "filename": filename,
        "content_type": content_type,
    })

    if "error" in create_resp:
        print(json.dumps(create_resp, indent=2))
        sys.exit(1)

    upload_id = create_resp.get("id")
    if not upload_id:
        print(json.dumps({"error": "No upload ID returned", "response": create_resp}, indent=2))
        sys.exit(1)

    # Step 2: Send the file binary
    send_resp = notion_multipart_upload(
        f"/file_uploads/{upload_id}/send",
        file_path,
        content_type,
    )

    if "error" in send_resp:
        print(json.dumps(send_resp, indent=2))
        sys.exit(1)

    # Output the result
    result = {
        "file_upload_id": send_resp.get("id", upload_id),
        "status": send_resp.get("status", "unknown"),
        "filename": filename,
        "content_type": content_type,
        "size_bytes": file_size,
    }
    print(json.dumps(result, indent=2))


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="Notion API helper for PTL skill")
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # discover
    subparsers.add_parser("discover", help="Search for all shared databases")

    # schema
    p_schema = subparsers.add_parser("schema", help="Get database schema")
    p_schema.add_argument("db_id", help="Database ID")

    # pull
    p_pull = subparsers.add_parser("pull", help="Fetch pages from a database")
    p_pull.add_argument("db_id", help="Database ID")
    p_pull.add_argument("--since", help="Only pages modified after this ISO date")
    p_pull.add_argument("--sorts", help="Sort specification as JSON")

    # create
    p_create = subparsers.add_parser("create", help="Create a page in a database")
    p_create.add_argument("db_id", help="Database ID")
    p_create.add_argument("--props", required=True, help="Properties as JSON object")

    # update
    p_update = subparsers.add_parser("update", help="Update a page")
    p_update.add_argument("page_id", help="Page ID")
    p_update.add_argument("--props", required=True, help="Properties to update as JSON")

    # query
    p_query = subparsers.add_parser("query", help="Query a database with filters")
    p_query.add_argument("db_id", help="Database ID")
    p_query.add_argument("--filter", help="Notion filter as JSON")
    p_query.add_argument("--sorts", help="Sort specification as JSON")

    # add-properties
    p_add_props = subparsers.add_parser("add-properties", help="Add properties to a database schema")
    p_add_props.add_argument("db_id", help="Database ID")
    p_add_props.add_argument("--props", required=True, help="Property definitions as JSON")

    # get-blocks
    p_get_blocks = subparsers.add_parser("get-blocks", help="Get page body content (child blocks)")
    p_get_blocks.add_argument("page_id", help="Page ID")

    # append-blocks
    p_append_blocks = subparsers.add_parser("append-blocks", help="Append blocks to a page body")
    p_append_blocks.add_argument("page_id", help="Page ID")
    p_append_blocks.add_argument("--blocks", required=True, help="Blocks as JSON array")

    # upload-file
    p_upload = subparsers.add_parser("upload-file", help="Upload a file to Notion")
    p_upload.add_argument("path", help="Path to file to upload (max 20MB)")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        sys.exit(1)

    commands = {
        "discover": cmd_discover,
        "schema": cmd_schema,
        "pull": cmd_pull,
        "create": cmd_create,
        "update": cmd_update,
        "query": cmd_query,
        "add-properties": cmd_add_properties,
        "get-blocks": cmd_get_blocks,
        "append-blocks": cmd_append_blocks,
        "upload-file": cmd_upload_file,
    }

    commands[args.command](args)


if __name__ == "__main__":
    main()
