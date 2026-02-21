#!/usr/bin/env python3
"""Merge Notion API pull results into a local PTL cache file."""
import json
import sys


def merge(cache_path, api_json_path):
    with open(cache_path) as f:
        cache = json.load(f)

    with open(api_json_path) as f:
        api_data = json.load(f)

    if "items" not in cache:
        cache["items"] = {}

    new_count = 0
    updated_count = 0

    for page in api_data["pages"]:
        page_id = page["id"]

        # Flatten properties: extract just the value from {type, value}
        props = {}
        for k, v in page["properties"].items():
            props[k] = v.get("value")

        item = {
            "id": page_id,
            "properties": props,
            "lastEditedRemote": page["last_edited_time"],
            "url": page["url"]
        }

        if page_id in cache["items"]:
            updated_count += 1
        else:
            new_count += 1

        cache["items"][page_id] = item

    with open(cache_path, 'w') as f:
        json.dump(cache, f, indent=2, ensure_ascii=False)

    total = len(cache["items"])
    print(json.dumps({"new": new_count, "updated": updated_count, "total": total}))


if __name__ == "__main__":
    merge(sys.argv[1], sys.argv[2])
