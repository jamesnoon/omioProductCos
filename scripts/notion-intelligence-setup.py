#!/usr/bin/env python3
"""
Set up Notion Market Intelligence database schemas.
Adds all properties to the 7 signal databases per the supply/demand attribution plan.
"""

import json
import os
import urllib.request
from pathlib import Path


def _load_token():
    """Load PERSONAL_PA_NOTION_TOKEN from .env file."""
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if env_path.exists():
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if line.startswith("PERSONAL_PA_NOTION_TOKEN="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    token = os.environ.get("PERSONAL_PA_NOTION_TOKEN")
    if token:
        return token
    raise RuntimeError("PERSONAL_PA_NOTION_TOKEN not found in .env or environment")


TOKEN = _load_token()
NOTION_VERSION = "2022-06-28"

DATABASES = {
    "calendar_events":      "30eb86c5-87a2-8074-be4e-e162d100ba11",
    "engineering_works":    "30eb86c5-87a2-800e-a58d-d960b67ab4b9",
    "regulatory_political": "30eb86c5-87a2-8095-952a-cb729835ece3",
    "industry_carrier":     "30eb86c5-87a2-80ed-ac30-f3fa6b8bd70b",
    "macro_affordability":  "30eb86c5-87a2-8051-9a0e-fcec30ec3b0c",
    "prices_fees":          "30eb86c5-87a2-80b7-a98f-c2f7131730ac",
    "competitor_intel":     "30eb86c5-87a2-801a-9922-f57567c39b61",
}

# ─── Reusable option sets ───

CONFIDENCE_OPTIONS = [
    {"name": "Low", "color": "orange"},
    {"name": "Medium", "color": "yellow"},
    {"name": "High", "color": "green"},
]

CORRIDOR_OPTIONS = [
    {"name": "East Coast Main Line", "color": "blue"},
    {"name": "West Coast Main Line", "color": "red"},
    {"name": "Great Western", "color": "green"},
    {"name": "Cross Country", "color": "orange"},
    {"name": "Scottish", "color": "purple"},
    {"name": "London Commuter", "color": "pink"},
    {"name": "TransPennine", "color": "yellow"},
    {"name": "Regional", "color": "gray"},
    {"name": "All", "color": "default"},
]

GEOGRAPHY_OPTIONS = [
    {"name": "UK-wide", "color": "default"},
    {"name": "England", "color": "blue"},
    {"name": "Scotland", "color": "purple"},
    {"name": "Wales", "color": "red"},
    {"name": "South East", "color": "green"},
    {"name": "North West", "color": "orange"},
    {"name": "North East", "color": "yellow"},
    {"name": "Midlands", "color": "brown"},
    {"name": "South West", "color": "pink"},
]

SEGMENT_OPTIONS = [
    {"name": "Leisure", "color": "blue"},
    {"name": "Business", "color": "purple"},
    {"name": "Commuter", "color": "orange"},
]

ROUTE_OPTIONS = [
    {"name": "London — Edinburgh"}, {"name": "London — York"},
    {"name": "London — Newcastle"}, {"name": "London — Leeds"},
    {"name": "London — Manchester"}, {"name": "London — Birmingham"},
    {"name": "London — Glasgow"}, {"name": "London — Liverpool"},
    {"name": "London — Bristol"}, {"name": "London — Cardiff"},
    {"name": "London — Exeter"}, {"name": "Birmingham — Manchester"},
    {"name": "Birmingham — Bristol"}, {"name": "Edinburgh — Aberdeen"},
    {"name": "Glasgow — Edinburgh"}, {"name": "Glasgow — Inverness"},
    {"name": "London — Ashford"}, {"name": "London — Canterbury"},
    {"name": "London — Tonbridge"}, {"name": "Manchester — Leeds"},
    {"name": "Manchester — Newcastle"}, {"name": "Liverpool — Manchester"},
    {"name": "Leeds — Sheffield"}, {"name": "Manchester — Sheffield"},
    {"name": "Leeds — Hull"},
]

CARRIER_OPTIONS = [
    {"name": "LNER", "color": "red"},
    {"name": "Avanti West Coast", "color": "gray"},
    {"name": "GWR", "color": "green"},
    {"name": "CrossCountry", "color": "orange"},
    {"name": "ScotRail", "color": "blue"},
    {"name": "Southeastern", "color": "purple"},
    {"name": "TransPennine Express", "color": "yellow"},
    {"name": "Northern", "color": "pink"},
    {"name": "Network Rail", "color": "brown"},
    {"name": "Other", "color": "default"},
]

# ─── Common signal properties (added to every database) ───

def signal_props():
    return {
        "Market demand": {"number": {"format": "number"}},
        "Market supply": {"number": {"format": "number"}},
        "Omio demand": {"number": {"format": "number"}},
        "Omio supply": {"number": {"format": "number"}},
        "Confidence": {"select": {"options": CONFIDENCE_OPTIONS}},
    }


# ─── Per-database schemas ───

def calendar_events_props():
    props = {
        "Type": {"select": {"options": [
            {"name": "Public Holiday", "color": "red"},
            {"name": "School Holiday", "color": "orange"},
            {"name": "Cultural", "color": "purple"},
            {"name": "Sporting", "color": "green"},
            {"name": "Religious", "color": "yellow"},
        ]}},
        "Date range": {"date": {}},
        "Geography": {"multi_select": {"options": GEOGRAPHY_OPTIONS}},
        "Corridors affected": {"multi_select": {"options": CORRIDOR_OPTIONS}},
        "Recurring": {"checkbox": {}},
        "Recurrence note": {"rich_text": {}},
        "Demand segment": {"multi_select": {"options": SEGMENT_OPTIONS}},
        "Notes": {"rich_text": {}},
    }
    props.update(signal_props())
    return props


def engineering_works_props():
    props = {
        "NR reference": {"rich_text": {}},
        "Date range": {"date": {}},
        "Routes affected": {"multi_select": {"options": ROUTE_OPTIONS}},
        "Corridors affected": {"multi_select": {"options": CORRIDOR_OPTIONS}},
        "Severity": {"select": {"options": [
            {"name": "Minor", "color": "yellow"},
            {"name": "Moderate", "color": "orange"},
            {"name": "Major", "color": "red"},
            {"name": "Line closed", "color": "red"},
        ]}},
        "Supply reduction estimate": {"number": {"format": "percent"}},
        "Alternative routing": {"rich_text": {}},
        "Demand displacement": {"select": {"options": [
            {"name": "Absorbed", "color": "green"},
            {"name": "Shifted to adjacent days", "color": "yellow"},
            {"name": "Lost", "color": "red"},
        ]}},
        "Source": {"url": {}},
    }
    props.update(signal_props())
    return props


def regulatory_political_props():
    props = {
        "Date": {"date": {}},
        "Category": {"select": {"options": [
            {"name": "Regulatory", "color": "blue"},
            {"name": "Political", "color": "purple"},
            {"name": "Legal", "color": "gray"},
            {"name": "Industry reform", "color": "orange"},
        ]}},
        "Geography": {"multi_select": {"options": GEOGRAPHY_OPTIONS}},
        "Summary": {"rich_text": {}},
        "Impact horizon": {"select": {"options": [
            {"name": "Immediate", "color": "red"},
            {"name": "3-6 months", "color": "orange"},
            {"name": "6-12 months", "color": "yellow"},
            {"name": "1-3 years", "color": "green"},
        ]}},
        "Threat to Omio": {"select": {"options": [
            {"name": "None", "color": "default"},
            {"name": "Low", "color": "green"},
            {"name": "Medium", "color": "yellow"},
            {"name": "High", "color": "orange"},
            {"name": "Critical", "color": "red"},
        ]}},
        "Source URL": {"url": {}},
        "Assessed by": {"rich_text": {}},
        "Review date": {"date": {}},
    }
    props.update(signal_props())
    return props


def industry_carrier_props():
    props = {
        "Date": {"date": {}},
        "Carrier(s)": {"multi_select": {"options": CARRIER_OPTIONS}},
        "Type": {"select": {"options": [
            {"name": "Service change", "color": "blue"},
            {"name": "Fare change", "color": "green"},
            {"name": "Industrial action", "color": "red"},
            {"name": "Fleet", "color": "purple"},
            {"name": "Partnership", "color": "orange"},
            {"name": "Franchise", "color": "yellow"},
        ]}},
        "Routes affected": {"multi_select": {"options": ROUTE_OPTIONS}},
        "Description": {"rich_text": {}},
        "Duration": {"select": {"options": [
            {"name": "One-off", "color": "gray"},
            {"name": "Days", "color": "yellow"},
            {"name": "Weeks", "color": "orange"},
            {"name": "Ongoing", "color": "red"},
            {"name": "Permanent", "color": "purple"},
        ]}},
        "Source URL": {"url": {}},
    }
    props.update(signal_props())
    return props


def macro_affordability_props():
    props = {
        "Date assessed": {"date": {}},
        "Geography": {"select": {"options": [
            {"name": "UK-wide", "color": "default"},
            {"name": "South East", "color": "green"},
            {"name": "North West", "color": "orange"},
            {"name": "North East", "color": "yellow"},
            {"name": "Scotland", "color": "purple"},
            {"name": "Wales", "color": "red"},
            {"name": "Midlands", "color": "brown"},
            {"name": "South West", "color": "pink"},
        ]}},
        "Metric type": {"select": {"options": [
            {"name": "Disposable income", "color": "green"},
            {"name": "CPI", "color": "blue"},
            {"name": "Fuel cost", "color": "orange"},
            {"name": "Regulated fare change", "color": "red"},
            {"name": "Competitor pricing", "color": "purple"},
        ]}},
        "Value": {"number": {"format": "number"}},
        "YoY change": {"number": {"format": "percent"}},
        "QoQ change": {"number": {"format": "percent"}},
        "Segment affected": {"multi_select": {"options": SEGMENT_OPTIONS}},
        "Source": {"url": {}},
        "Notes": {"rich_text": {}},
    }
    props.update(signal_props())
    return props


def prices_fees_props():
    props = {
        "Effective date": {"date": {}},
        "Type": {"select": {"options": [
            {"name": "Regulated fare", "color": "red"},
            {"name": "Omio booking fee", "color": "orange"},
            {"name": "Provider commission change", "color": "purple"},
            {"name": "Competitor price move", "color": "blue"},
        ]}},
        "Corridors affected": {"multi_select": {"options": CORRIDOR_OPTIONS}},
        "Change %": {"number": {"format": "percent"}},
        "Price elasticity note": {"rich_text": {}},
    }
    props.update(signal_props())
    return props


def competitor_intel_props():
    props = {
        "Date": {"date": {}},
        "Competitor": {"select": {"options": [
            {"name": "Trainline", "color": "green"},
            {"name": "National Rail", "color": "blue"},
            {"name": "Carrier Direct", "color": "orange"},
            {"name": "Google", "color": "red"},
            {"name": "Omio", "color": "purple"},
            {"name": "Other", "color": "gray"},
        ]}},
        "Type": {"select": {"options": [
            {"name": "Feature launch", "color": "blue"},
            {"name": "Brand campaign", "color": "purple"},
            {"name": "Price change", "color": "green"},
            {"name": "Partnership", "color": "orange"},
            {"name": "Market entry", "color": "red"},
            {"name": "UX change", "color": "yellow"},
            {"name": "App update", "color": "pink"},
        ]}},
        "Description": {"rich_text": {}},
        "Routes/corridors affected": {"multi_select": {"options": CORRIDOR_OPTIONS}},
        "Segment affected": {"multi_select": {"options": SEGMENT_OPTIONS}},
        "Estimated duration": {"select": {"options": [
            {"name": "One-off", "color": "gray"},
            {"name": "Weeks", "color": "yellow"},
            {"name": "Months", "color": "orange"},
            {"name": "Permanent", "color": "purple"},
        ]}},
        "Source URL": {"url": {}},
        "Our response": {"rich_text": {}},
        "Response status": {"select": {"options": [
            {"name": "No action", "color": "default"},
            {"name": "Monitoring", "color": "yellow"},
            {"name": "Planned", "color": "orange"},
            {"name": "In progress", "color": "blue"},
            {"name": "Shipped", "color": "green"},
        ]}},
    }
    props.update(signal_props())
    return props


# ─── API call ───

def update_database(db_id, properties, description=None):
    url = f"https://api.notion.com/v1/databases/{db_id}"
    body = {"properties": properties}
    if description:
        body["description"] = [{"type": "text", "text": {"content": description}}]

    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="PATCH")
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Notion-Version", NOTION_VERSION)
    req.add_header("Content-Type", "application/json")

    try:
        with urllib.request.urlopen(req) as resp:
            result = json.loads(resp.read())
            prop_count = len(result.get("properties", {}))
            return True, prop_count
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8")
        return False, error_body


# ─── Main ───

SCHEMA_MAP = [
    ("calendar_events",      "Calendar & Events",       calendar_events_props(),      "Public holidays, school holidays, cultural events, sporting events. Recurring calendar signals affecting supply/demand."),
    ("engineering_works",    "Engineering Works",        engineering_works_props(),     "Planned infrastructure disruption from Network Rail. Pure supply-side signals."),
    ("regulatory_political", "Regulatory & Political",   regulatory_political_props(), "Policy, regulation, legal and industry reform developments. Slow-burn, high-impact signals."),
    ("industry_carrier",     "Industry & Carrier",       industry_carrier_props(),     "Operator-level news: service changes, fare changes, industrial action, fleet updates."),
    ("macro_affordability",  "Macro & Affordability",    macro_affordability_props(),  "Economic conditions affecting travel demand: disposable income, CPI, fuel costs, fare levels."),
    ("prices_fees",          "Price & Fee Changes",      prices_fees_props(),          "Pricing signals: regulated fares, Omio fees, provider commission, competitor pricing."),
    ("competitor_intel",     "Competitor Intelligence",   competitor_intel_props(),     "Competitor feature launches, brand campaigns, pricing moves. Primary source of Omio-specific demand signals."),
]

if __name__ == "__main__":
    print("Setting up Market Intelligence database schemas...\n")

    for key, label, props, desc in SCHEMA_MAP:
        db_id = DATABASES[key]
        print(f"  {label} ({db_id[:8]}...) — {len(props)} properties ... ", end="", flush=True)
        ok, detail = update_database(db_id, props, desc)
        if ok:
            print(f"OK ({detail} total props)")
        else:
            print(f"FAILED\n    {detail}")

    print("\nDone.")
